import { createHash, timingSafeEqual } from "node:crypto";
import pg from "pg";
import { isIsoDate } from "../../../../db/iso-date";
import { readBoundedBody } from "../read-bounded-body";

export const runtime = "nodejs";

function authorized(request: Request) {
  const token = process.env.INGEST_TOKEN;
  if (!token) return false;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  return Boolean(supplied) && timingSafeEqual(createHash("sha256").update(supplied).digest(), createHash("sha256").update(token).digest());
}

export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) return Response.json({ error: "Database unavailable" }, { status: 503 });
  const url = new URL(request.url);
  const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  const stage = url.searchParams.get("stage");
  if (!isIsoDate(date) || !["extract", "judge"].includes(stage ?? "")) return Response.json({ error: "Invalid gate request" }, { status: 400 });
  const queue = url.searchParams.get("pending") === "true";
  const priorityDates = (url.searchParams.get("priorityDates") ?? url.searchParams.get("priorityDate") ?? date).split(",");
  if (priorityDates.length > 8 || priorityDates.some((value) => !isIsoDate(value)) || (queue && url.searchParams.has("date"))) return Response.json({ error: "Invalid queue request" }, { status: 400 });
  const readyForMarketDate = url.searchParams.get("readyForMarketDate");
  if (readyForMarketDate && (!isIsoDate(readyForMarketDate) || stage !== "judge" || !url.searchParams.has("date"))) return Response.json({ error: "Invalid readiness request" }, { status: 400 });
  const judgeFromStoredFacts = stage === "judge" && process.env.EODHD_PRIVATE_USE === "on";
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    type GateRow = { gate_date: string; symbols: string[]; reasons: Record<string, string[]>; accessions: Record<string, string[]>; extracted_at: Date | null; judged_at: Date | null; revision: number };
    const columns = "gate_date::text,symbols,reasons,accessions,extracted_at,judged_at,revision";
    if (queue) {
      const cursor = (await pool.query<{ cursor: string | null }>("SELECT counts->>'cursor' AS cursor FROM job_runs WHERE job=$1", [`${stage}-capacity`])).rows[0]?.cursor ?? "0001-01-01";
      const eligibility = stage === "extract" ? "extracted_at IS NULL" : "judged_at IS NULL AND extracted_at IS NOT NULL";
      const result = await pool.query<GateRow & { pending_gates: string; pending_symbols: string }>(
        `SELECT ${columns}, count(*) OVER ()::text AS pending_gates, sum(cardinality(symbols)) OVER ()::text AS pending_symbols
         FROM scheduled_gates WHERE gate_date <= $1::date AND ${eligibility}
         ORDER BY (gate_date=ANY($2::date[])) DESC, CASE WHEN gate_date=ANY($2::date[]) THEN gate_date END DESC, (gate_date > $3::date) DESC, gate_date LIMIT 40`, [date, priorityDates, cursor]);
      const totals = stage === "judge" ? (await pool.query<{ pending_gates: string; pending_symbols: string }>("SELECT count(*)::text AS pending_gates, COALESCE(sum(cardinality(symbols)),0)::text AS pending_symbols FROM scheduled_gates WHERE gate_date <= $1::date AND judged_at IS NULL", [date])).rows[0] : result.rows[0];
      return Response.json({ gates: result.rows.map((row) => ({ asOf: row.gate_date, symbols: row.symbols, reasons: row.reasons, accessions: row.accessions, revision: row.revision, consumed: false })), pendingGates: Number(totals?.pending_gates ?? 0), pendingSymbols: Number(totals?.pending_symbols ?? 0) });
    }
    // Take the oldest pending work first so a later gate cannot hide an unrelated symbol.
    const pending = url.searchParams.has("date") ? null : await pool.query<GateRow>(
      `SELECT ${columns} FROM scheduled_gates WHERE gate_date <= $1::date AND ${stage === "extract" ? "extracted_at IS NULL" : judgeFromStoredFacts ? "judged_at IS NULL" : "judged_at IS NULL AND extracted_at IS NOT NULL"} ORDER BY gate_date LIMIT 1`, [date]);
    const result = pending?.rows.length ? pending : await pool.query<GateRow>(
      `SELECT ${columns} FROM scheduled_gates WHERE gate_date=$1::date`, [date]);
    if (!result.rows.length) return Response.json({ error: `No detect gate for ${date}` }, { status: 404 });
    const row = result.rows[0];
    if (stage === "judge" && !judgeFromStoredFacts && !row.extracted_at && !readyForMarketDate) return Response.json({ error: "Extraction has not completed" }, { status: 409 });
    const consumed = stage === "extract" ? Boolean(row.extracted_at) : Boolean(row.judged_at);
    const ready = readyForMarketDate ? Boolean(row.extracted_at) && (await pool.query<{ ready: boolean }>(
      "SELECT EXISTS(SELECT 1 FROM reconcile_runs WHERE as_of=$1::date AND completed_at >= $2::timestamptz) AS ready", [readyForMarketDate, row.extracted_at])).rows[0].ready : undefined;
    const progress = readyForMarketDate && !consumed ? (await pool.query<{ progress: { revision: number; symbol: string } | null }>("SELECT counts->'judgeCursors'->$1 AS progress FROM job_runs WHERE job='judge-capacity'", [row.gate_date])).rows[0]?.progress : null;
    return Response.json({ asOf: row.gate_date, symbols: consumed ? [] : row.symbols, reasons: consumed ? {} : row.reasons, accessions: consumed ? {} : row.accessions, consumed, revision: row.revision, ...(ready === undefined ? {} : { ready }), ...(progress?.revision === row.revision ? { symbolCursor: progress.symbol } : {}) });
  } finally { await pool.end(); }
}

export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) return Response.json({ error: "Database unavailable" }, { status: 503 });
  const raw = await readBoundedBody(request, 1024);
  if (raw === null) return Response.json({ error: "Payload too large" }, { status: 413 });
  let body: unknown;
  try { body = raw ? JSON.parse(raw) : null; }
  catch { return Response.json({ error: "Invalid gate request" }, { status: 400 }); }
  if (body && typeof body === "object" && "action" in body) {
    if (!("stage" in body) || !["extract", "judge"].includes(String(body.stage)) || !("owner" in body) || typeof body.owner !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.owner) || !["claim", "release", "advance", "page"].includes(String(body.action))) return Response.json({ error: "Invalid capacity lease" }, { status: 400 });
    if (body.action === "advance" && (!("cursor" in body) || typeof body.cursor !== "string" || !isIsoDate(body.cursor))) return Response.json({ error: "Invalid capacity cursor" }, { status: 400 });
    if (body.action === "page" && (body.stage !== "judge" || !("date" in body) || typeof body.date !== "string" || !isIsoDate(body.date) || !("revision" in body) || !Number.isInteger(body.revision) || Number(body.revision) < 1 || !("symbol" in body) || typeof body.symbol !== "string" || !/^[A-Z][A-Z0-9.-]{0,9}$/.test(body.symbol))) return Response.json({ error: "Invalid symbol cursor" }, { status: 400 });
    const leaseId = body.stage === "extract" ? "42bec723-c365-4cc7-98ab-d045e151ca01" : "42bec723-c365-4cc7-98ab-d045e151ca02";
    const seconds = body.stage === "extract" ? 7200 : 3600;
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const result = body.action === "claim"
        ? await pool.query(`INSERT INTO job_runs (run_id,job,started_at,status,counts) VALUES ($1,$2,now(),'running',jsonb_build_object('owner',$3::text))
            ON CONFLICT (run_id) DO UPDATE SET started_at=now(),ended_at=NULL,status='running',counts=job_runs.counts || EXCLUDED.counts
            WHERE job_runs.status <> 'running' OR job_runs.started_at < now() - ($4::int * interval '1 second')
            RETURNING started_at`, [leaseId, `${body.stage}-capacity`, body.owner, seconds + 60])
        : body.action === "page"
          ? await pool.query(`UPDATE job_runs j SET counts=jsonb_set(counts,'{judgeCursors}',
              COALESCE((SELECT jsonb_object_agg(p.key,p.value) FROM jsonb_each(COALESCE(counts->'judgeCursors','{}')) p
                JOIN scheduled_gates g ON g.gate_date::text=p.key WHERE g.judged_at IS NULL AND g.revision=(p.value->>'revision')::int),'{}')
              || jsonb_build_object($3::text,jsonb_build_object('revision',$4::int,'symbol',$5::text)))
            WHERE run_id=$1 AND counts->>'owner'=$2 AND status='running'
              AND EXISTS(SELECT 1 FROM scheduled_gates WHERE gate_date=$3::date AND revision=$4::int AND judged_at IS NULL AND $5::text=ANY(symbols))
            RETURNING started_at`, [leaseId, body.owner, "date" in body ? body.date : null, "revision" in body ? body.revision : null, "symbol" in body ? body.symbol : null])
          : body.action === "advance"
          ? await pool.query("UPDATE job_runs SET counts=counts || jsonb_build_object('cursor',$3::text) WHERE run_id=$1 AND counts->>'owner'=$2 AND status='running' RETURNING started_at", [leaseId, body.owner, "cursor" in body ? body.cursor : null])
          : await pool.query("UPDATE job_runs SET status='ok',ended_at=now() WHERE run_id=$1 AND counts->>'owner'=$2 AND status='running' RETURNING started_at", [leaseId, body.owner]);
      if (!result.rowCount) return Response.json({ error: "Capacity lease unavailable" }, { status: 409 });
      return Response.json({ recorded: true, deadline: new Date(new Date(result.rows[0].started_at).getTime() + seconds * 1000).toISOString() });
    } finally { await pool.end(); }
  }
  if (!body || typeof body !== "object" || !("date" in body) || !("stage" in body) || !("revision" in body) || typeof body.date !== "string" || !isIsoDate(body.date) || typeof body.stage !== "string" || !["extract", "judge"].includes(body.stage) || typeof body.revision !== "number" || !Number.isInteger(body.revision) || body.revision < 1) return Response.json({ error: "Invalid gate request" }, { status: 400 });
  if (body.stage === "judge" && (!("completedSymbols" in body) || !Array.isArray(body.completedSymbols) || body.completedSymbols.length > 40 || body.completedSymbols.some((symbol) => typeof symbol !== "string" || !/^[A-Z][A-Z0-9.-]{0,9}$/.test(symbol)) || new Set(body.completedSymbols).size !== body.completedSymbols.length)) return Response.json({ error: "Invalid completed symbols" }, { status: 400 });
  const completedSymbols = "completedSymbols" in body ? body.completedSymbols : undefined;
  const judgeFromStoredFacts = body.stage === "judge" && process.env.EODHD_PRIVATE_USE === "on";
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const result = body.stage === "extract"
      ? await pool.query("UPDATE scheduled_gates SET extracted_at=COALESCE(extracted_at,now()) WHERE gate_date=$1::date AND revision=$2 RETURNING gate_date", [body.date, body.revision])
      : await pool.query(`UPDATE scheduled_gates SET
          symbols=ARRAY(SELECT symbol FROM unnest(symbols) WITH ORDINALITY AS remaining(symbol, position) WHERE symbol <> ALL($3::text[]) ORDER BY position),
          judged_at=CASE WHEN symbols <@ $3::text[] THEN COALESCE(judged_at,now()) ELSE NULL END
        WHERE gate_date=$1::date AND revision=$2 AND judged_at IS NULL
          AND $3::text[] <@ symbols AND (cardinality($3::text[]) > 0 OR cardinality(symbols) = 0)
          ${judgeFromStoredFacts ? "" : "AND extracted_at IS NOT NULL"} RETURNING gate_date`, [body.date, body.revision, completedSymbols]);
    if (!result.rowCount) return Response.json({ error: "Gate unavailable" }, { status: 409 });
    return Response.json({ recorded: true });
  } finally { await pool.end(); }
}
