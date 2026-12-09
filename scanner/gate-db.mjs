import { CALENDAR_FIRST_DAY, CALENDAR_LAST_DAY, previousSession } from "./trading-calendar.mjs";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { getToken, lastUsTradingDay } from "./run-scan.mjs";
/** Scanner pods use the protected web endpoint so database credentials stay in the web and job pods. */
/** The scheduled detect/extract/judge chain runs at 06:10-08:35 UTC, before the US close. Keep an older pending gate on its original market date. */
const iso = (d) => d.toISOString().slice(0, 10);
const lastSunday = (year, month) => { const d = new Date(Date.UTC(year, month + 1, 0)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return iso(d); };
/** Central European summer time runs from the last Sunday of March to the last Sunday of October. */
export const isEuropeSummerTime = (date) => { const year = Number(date.slice(0, 4)); return date >= lastSunday(year, 2) && date < lastSunday(year, 9); };

/**
 * The market session a gate belongs to. Detect runs at 01:35 Bratislava time and the gate is dated by the UTC day of that run. In summer time the run
 * is 23:35 UTC, so the gate date is still the session day itself; in winter it is 00:35 UTC, so the gate date is the day after. Taking the previous
 * session in both seasons made the judge read the scores of the session before the last one for the whole summer.
 */
export function gateTradingDay(gateDate) {
  const local = new Date(`${gateDate}T00:00:00Z`);
  if (isEuropeSummerTime(gateDate)) local.setUTCDate(local.getUTCDate() + 1);
  const localDate = iso(local);
  if (localDate > CALENDAR_FIRST_DAY && localDate <= CALENDAR_LAST_DAY) return previousSession(localDate);
  const day = new Date(`${localDate}T00:00:00Z`);
  do { day.setUTCDate(day.getUTCDate() - 1); } while (day.getUTCDay() === 0 || day.getUTCDay() === 6);
  return iso(day);
}

export async function readGate(baseUrl, token, stage, date = null, requireReady = false) {
  const response = await fetch(`${baseUrl}/api/ingest/gate?${new URLSearchParams({ stage, ...(date ? { date } : {}), ...(requireReady && stage === "judge" && date ? { readyForMarketDate: gateTradingDay(date) } : {}) })}`, {
    headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`gate ${stage} HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
  const gate = await response.json();
  if (!Array.isArray(gate.symbols) || !/^\d{4}-\d{2}-\d{2}$/.test(gate.asOf) || (date && gate.asOf !== date) || !Number.isInteger(gate.revision)) throw new Error("invalid database gate");
  if (requireReady && stage === "judge" && typeof gate.ready !== "boolean") throw new Error("invalid gate readiness");
  return gate;
}

export async function consumeGate(baseUrl, token, stage, date, revision, completedSymbols = undefined) {
  const response = await fetch(`${baseUrl}/api/ingest/gate`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ stage, date, revision, ...(stage === "judge" ? { completedSymbols } : {}) }), signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`gate ${stage} completion HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

export function priorityGateDate(now = new Date()) {
  return priorityGateDates(now)[0] ?? iso(now);
}

export function priorityGateDates(now = new Date()) {
  const session = lastUsTradingDay(now);
  const day = new Date(now);
  if (session === iso(now)) day.setUTCDate(day.getUTCDate() + 1);
  const dates = [];
  for (let i = 0; i < 8; i++) {
    const date = iso(day);
    if (gateTradingDay(date) === session) dates.push(date);
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return dates;
}

export async function readPendingGates(baseUrl, token, stage) {
  const response = await fetch(`${baseUrl}/api/ingest/gate?${new URLSearchParams({ stage, pending: "true", priorityDates: priorityGateDates().join(",") })}`, {
    headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`gate queue ${stage} HTTP ${response.status}`);
  const queue = await response.json();
  if (!Array.isArray(queue.gates) || queue.gates.length > 40 || !Number.isSafeInteger(queue.pendingGates) || queue.pendingGates < 0 || !Number.isSafeInteger(queue.pendingSymbols) || queue.pendingSymbols < 0 || queue.gates.some((gate) => !Array.isArray(gate.symbols) || !/^\d{4}-\d{2}-\d{2}$/.test(gate.asOf) || !Number.isInteger(gate.revision))) throw new Error("invalid database gate queue");
  return queue;
}

export function assertCapacity(options) {
  if (!options.capacity) return;
  const reason = options.capacity.cancelled ? "cancelled" : Date.now() >= options.capacity.deadline - 60_000 ? "deadline" : null;
  if (reason) throw Object.assign(new Error(`capacity ${reason}; work remains pending`), { scannerExitCode: 5, exitCode: 5, capacityStop: reason });
}

export function capacityTimeout(options) {
  assertCapacity(options);
  return Math.min(options.timeoutS, options.capacity ? Math.max(0.001, (options.capacity.deadline - Date.now() - 60_000) / 1000) : options.timeoutS);
}

export async function withCapacity(stage, options, run) {
  if (options.dryRun) return run(options);
  if (options.symbolsFile && JSON.parse(readFileSync(options.symbolsFile, "utf8")).symbols?.length === 0) return run(options);
  const token = getToken();
  if (!token) return run(options);
  const owner = randomUUID();
  const send = async (action, fields = {}) => {
    const response = await fetch(`${options.baseUrl}/api/ingest/gate`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ action, stage, owner, ...fields }), signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw Object.assign(new Error(`capacity ${action} HTTP ${response.status}`), { scannerExitCode: 2 });
    return response.json();
  };
  const lease = await send("claim");
  const deadline = Date.parse(lease.deadline);
  if (!Number.isFinite(deadline)) throw new Error("invalid capacity deadline");
  const capacity = { deadline, cancelled: false, advanceCursor: (date) => send("advance", { cursor: date }), advanceSymbols: (date, revision, symbol) => send("page", { date, revision, symbol }) };
  const cancel = () => { capacity.cancelled = true; };
  process.on("SIGTERM", cancel);
  process.on("SIGINT", cancel);
  try { return await run({ ...options, capacity }); }
  finally {
    process.off("SIGTERM", cancel);
    process.off("SIGINT", cancel);
    await send("release").catch((error) => console.error(error.message));
  }
}

export async function drainGateQueue(stage, options, run, dependencies = {}) {
  const token = getToken();
  const queue = dependencies.queue ?? (() => readPendingGates(options.baseUrl, token, stage));
  const read = dependencies.read ?? ((date) => readGate(options.baseUrl, token, stage, date, true));
  const log = dependencies.log ?? console.error;
  const advance = dependencies.advance ?? options.capacity?.advanceCursor ?? (async () => {});
  const advanceSymbols = dependencies.advanceSymbols ?? options.capacity?.advanceSymbols ?? (async () => {});
  const snapshot = await queue();
  const counts = { succeeded: 0, skipped: 0, failures: 0, gatesAttempted: 0, pagesAttempted: 0 };
  let departed = 0;
  let stop = null;
  let failureExitCode = 0;
  try {
    for (const candidate of snapshot.gates) {
      assertCapacity(options);
      const attempted = new Set();
      counts.gatesAttempted++;
      await advance(candidate.asOf);
      while (counts.pagesAttempted < 40) {
        assertCapacity(options);
        const fresh = await read(candidate.asOf);
        if (fresh.consumed) break;
        if (fresh.ready === false) { log(`gate deferred: ${candidate.asOf}; waiting for extraction and matching reconciliation`); break; }
        if (fresh.revision !== candidate.revision) { counts.failures++; log(`gate revision changed: ${candidate.asOf}; pending for next invocation`); break; }
        const start = stage === "judge" ? Math.max(0, fresh.symbols.indexOf(fresh.symbolCursor)) : 0;
        const rotated = [...fresh.symbols.slice(start), ...fresh.symbols.slice(0, start)];
        const available = rotated.filter((symbol) => !attempted.has(symbol));
        if (fresh.symbols.length && !available.length) break;
        const symbols = stage === "judge" ? available.slice(0, options.maxSymbols) : available;
        for (const symbol of symbols) attempted.add(symbol);
        counts.pagesAttempted++;
        try {
          if (stage === "judge" && symbols.length) {
            const next = available[symbols.length] ?? rotated[(rotated.indexOf(symbols.at(-1)) + 1) % rotated.length];
            await advanceSymbols(fresh.asOf, fresh.revision, next);
          }
          const outcome = await run(options, { ...fresh, symbols });
          for (const key of ["succeeded", "skipped", "failures"]) counts[key] += outcome?.[key] ?? 0;
          departed += outcome?.departed ?? 0;
          if (outcome?.hadHardError) counts.failures++;
          log(`gate attempted: stage=${stage} gate=${fresh.asOf} marketDate=${gateTradingDay(fresh.asOf)} symbols=${symbols.length}`);
        } catch (error) {
          if (error.scannerExitCode === 5 || error.exitCode === 5 || error.scannerExitCode === 2 || /\bHTTP (?:401|402|403)\b/.test(error.message)) throw error;
          counts.failures++;
          counts.succeeded += error.counts?.succeeded ?? 0;
          counts.skipped += error.counts?.skipped ?? 0;
          departed += error.counts?.departed ?? 0;
          failureExitCode ||= error.scannerExitCode ?? 1;
          log(`gate failure: ${fresh.asOf}: ${error.message}; failed work stays pending`);
        }
        if (stage === "extract" || !symbols.length) break;
      }
      if (counts.pagesAttempted >= 40) break;
    }
  } catch (error) {
    stop = error;
    for (const key of ["succeeded", "skipped", "failures"]) counts[key] += error.counts?.[key] ?? 0;
    departed += error.counts?.departed ?? 0;
  }
  const pending = await queue();
  Object.assign(counts, { pendingGates: pending.pendingGates, pendingSymbols: pending.pendingSymbols, stop: stop?.capacityStop ?? (stop?.scannerExitCode === 5 || stop?.exitCode === 5 ? "budget" : stop || counts.failures ? "failure" : pending.pendingGates ? "partial" : "complete"), hadHardError: Boolean(stop || counts.failures || pending.pendingGates) });
  log(`capacity: ${JSON.stringify(counts)}`);
  if (stop) { log(`capacity stop: ${stop.message}`); throw Object.assign(stop, { counts }); }
  if (counts.failures && !counts.succeeded && !(counts.skipped - departed) && failureExitCode) throw Object.assign(new Error("gate failures; work remains pending"), { scannerExitCode: failureExitCode, counts });
  return counts;
}

export async function readReconciliationDates(db, current) {
  const cursor = (await db.query("SELECT counts->>'cursor' AS cursor FROM job_runs WHERE job='reconcile-capacity'", [])).rows[0]?.cursor ?? "0001-01-01";
  const calendar = [];
  for (const day = new Date(`${CALENDAR_FIRST_DAY}T00:00:00Z`); iso(day) <= CALENDAR_LAST_DAY; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = iso(day);
    try { calendar.push({ gate_date: date, market_date: gateTradingDay(date) }); }
    catch { continue; }
  }
  const result = await db.query(`WITH dated AS (
      SELECT calendar.market_date,max(g.extracted_at) AS extracted_at
      FROM scheduled_gates g JOIN jsonb_to_recordset($1::jsonb) AS calendar(gate_date date,market_date date) ON calendar.gate_date=g.gate_date
      WHERE g.extracted_at IS NOT NULL AND g.judged_at IS NULL GROUP BY calendar.market_date
    ), pending AS (
      SELECT d.market_date FROM dated d LEFT JOIN reconcile_runs r ON r.as_of=d.market_date
      WHERE r.completed_at IS NULL OR r.completed_at < d.extracted_at
    ) SELECT market_date::text,count(*) OVER ()::int AS pending_dates FROM pending
      ORDER BY (market_date=$2::date) DESC,(market_date > $3::date) DESC,market_date LIMIT 40`, [JSON.stringify(calendar), current, cursor]);
  const unmapped = await db.query("SELECT count(*)::int AS count FROM scheduled_gates WHERE extracted_at IS NOT NULL AND judged_at IS NULL AND NOT(gate_date=ANY($1::date[]))", [calendar.map((row) => row.gate_date)]);
  const selected = result.rows.map((row) => row.market_date);
  return { dates: [current, ...selected.filter((date) => date !== current)], selected, pendingDates: result.rows[0]?.pending_dates ?? 0, unmappedGates: unmapped.rows[0].count };
}

export async function reconciliationLease(db, owner, action, cursor = null) {
  const id = "42bec723-c365-4cc7-98ab-d045e151ca03";
  let result;
  if (action === "claim") result = await db.query(`INSERT INTO job_runs (run_id,job,started_at,status,counts) VALUES ($1,'reconcile-capacity',now(),'running',jsonb_build_object('owner',$2::text))
    ON CONFLICT (run_id) DO UPDATE SET started_at=now(),ended_at=NULL,status='running',counts=job_runs.counts || EXCLUDED.counts
    WHERE job_runs.status <> 'running' OR job_runs.started_at < now()-interval '660 seconds' RETURNING started_at`, [id, owner]);
  else if (action === "advance") result = await db.query("UPDATE job_runs SET counts=counts || jsonb_build_object('cursor',$3::text) WHERE run_id=$1 AND counts->>'owner'=$2 AND status='running' RETURNING started_at", [id, owner, cursor]);
  else if (action === "release") result = await db.query("UPDATE job_runs SET status='ok',ended_at=now() WHERE run_id=$1 AND counts->>'owner'=$2 AND status='running' RETURNING started_at", [id, owner]);
  else throw new Error("invalid reconciliation lease action");
  if (!result.rows.length) throw new Error(`reconciliation lease ${action} unavailable`);
  return { deadline: new Date(result.rows[0].started_at).getTime() + 600_000 };
}
