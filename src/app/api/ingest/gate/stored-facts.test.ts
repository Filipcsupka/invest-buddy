import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";

let db: PGlite;
vi.mock("pg", () => ({ default: { Pool: class {
  query(sql: string, params?: unknown[]) { return db.query(sql, params); }
  async end() {}
} } }));
import { GET, POST } from "./route";

const original = { database: process.env.DATABASE_URL, token: process.env.INGEST_TOKEN, privateUse: process.env.EODHD_PRIVATE_USE };
const headers = { authorization: "Bearer test-token" };
const get = (date?: string) => GET(new Request(`http://local/api/ingest/gate?stage=judge${date ? `&date=${date}` : ""}`, { headers }));
const post = (date: string, revision: number, completedSymbols?: string[]) => POST(new Request("http://local/api/ingest/gate", {
  method: "POST", headers, body: JSON.stringify({ stage: "judge", date, revision, completedSymbols }),
}));

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE TABLE scheduled_gates (
    gate_date date PRIMARY KEY, symbols text[] NOT NULL, reasons jsonb NOT NULL, accessions jsonb NOT NULL,
    extracted_at timestamptz, judged_at timestamptz, revision integer NOT NULL, judge_superseded_by date
  )`);
  await db.exec("CREATE TABLE job_runs (run_id uuid PRIMARY KEY,job text,started_at timestamptz,ended_at timestamptz,status text,counts jsonb)");
  await db.exec("CREATE TABLE reconcile_runs (as_of date PRIMARY KEY,completed_at timestamptz); CREATE TABLE score_results (as_of date)");
  process.env.DATABASE_URL = "postgresql://test";
  process.env.INGEST_TOKEN = "test-token";
});
afterEach(async () => {
  await db.exec("DELETE FROM scheduled_gates");
  await db.exec("DELETE FROM job_runs");
  await db.exec("DELETE FROM reconcile_runs; DELETE FROM score_results");
  delete process.env.EODHD_PRIVATE_USE;
});
afterAll(async () => {
  if (original.database === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = original.database;
  if (original.token === undefined) delete process.env.INGEST_TOKEN; else process.env.INGEST_TOKEN = original.token;
  if (original.privateUse === undefined) delete process.env.EODHD_PRIVATE_USE; else process.env.EODHD_PRIVATE_USE = original.privateUse;
  await db.close();
});

it("keeps unrelated older symbols pending and completes a gate by symbol", async () => {
  process.env.EODHD_PRIVATE_USE = "on";
  await db.query(`INSERT INTO scheduled_gates VALUES
    ('2000-01-03', ARRAY['AAPL'], '{}', '{}', NULL, now(), 1, NULL),
    ('2000-01-04', ARRAY['AMD'], '{"AMD":["new fact"]}', '{"AMD":[]}', NULL, NULL, 2, NULL),
    ('2000-01-05', ARRAY['AVGO'], '{"AVGO":["new fact"]}', '{"AVGO":[]}', NULL, NULL, 1, NULL)`);
  const first = await get();
  expect(first.status).toBe(200);
  expect(await first.json()).toMatchObject({ asOf: "2000-01-04", symbols: ["AMD"], revision: 2, consumed: false });
  expect((await post("2000-01-05", 2, ["AVGO"])).status).toBe(409);
  expect((await post("2000-01-05", 1, ["AVGO"])).status).toBe(200);
  expect(await (await get()).json()).toMatchObject({ asOf: "2000-01-04", symbols: ["AMD"] });
  expect((await post("2000-01-04", 2, ["AMD"])).status).toBe(200);
  const rows = (await db.query<{ gate_date: string; judged: boolean; superseded: string | null }>(
    "SELECT gate_date::text, judged_at IS NOT NULL AS judged, judge_superseded_by::text AS superseded FROM scheduled_gates ORDER BY gate_date")).rows;
  expect(rows).toEqual([
    { gate_date: "2000-01-03", judged: true, superseded: null },
    { gate_date: "2000-01-04", judged: true, superseded: null },
    { gate_date: "2000-01-05", judged: true, superseded: null },
  ]);
  // Nothing is pending any more.
  expect((await get()).status).toBe(404);
  expect(await (await get("2000-01-05")).json()).toMatchObject({ symbols: [], consumed: true });
  expect(await (await get("2000-01-04")).json()).toMatchObject({ symbols: [], consumed: true });
  // A gate re-opened by a newer detect revision is pending again and is the newest one.
  await db.query("UPDATE scheduled_gates SET revision=2, judged_at=NULL, symbols=ARRAY['AVGO','NVDA'] WHERE gate_date='2000-01-05'");
  expect(await (await get()).json()).toMatchObject({ asOf: "2000-01-05", symbols: ["AVGO", "NVDA"], revision: 2 });
  expect((await post("2000-01-05", 1, ["NVDA"])).status).toBe(409);
});

it("leaves uncompleted symbols in a large gate for the next page", async () => {
  process.env.EODHD_PRIVATE_USE = "on";
  const symbols = Array.from({ length: 69 }, (_, i) => `S${String(i).padStart(2, "0")}`);
  await db.query("INSERT INTO scheduled_gates VALUES ('2000-01-06', $1::text[], '{}', '{}', NULL, NULL, 1, NULL)", [symbols]);
  expect((await post("2000-01-06", 1, symbols.slice(0, 12))).status).toBe(200);
  expect(await (await get()).json()).toMatchObject({ asOf: "2000-01-06", symbols: symbols.slice(12), consumed: false });
  expect((await post("2000-01-06", 1, ["UNKNOWN"])).status).toBe(409);
  expect((await post("2000-01-06", 1, symbols.slice(12, 52))).status).toBe(200);
  expect((await post("2000-01-06", 1, symbols.slice(52))).status).toBe(200);
  await expect((await get("2000-01-06")).json()).resolves.toMatchObject({ symbols: [], consumed: true });
});

it("still waits for extraction when stored EODHD facts are disabled", async () => {
  process.env.EODHD_PRIVATE_USE = "off";
  await db.query(`INSERT INTO scheduled_gates VALUES ('2000-01-04', ARRAY['AMD'], '{}', '{}', NULL, NULL, 1, NULL)`);
  expect((await get("2000-01-04")).status).toBe(409);
  expect((await post("2000-01-04", 1, ["AMD"])).status).toBe(409);
});

it("prioritizes the requested current gate and retains older pending dates and revisions", async () => {
  await db.query(`INSERT INTO scheduled_gates VALUES
    ('2000-01-03', ARRAY['AAPL'], '{}', '{}', NULL, NULL, 1, NULL),
    ('2000-01-04', ARRAY['AMD'], '{}', '{}', NULL, NULL, 2, NULL),
    ('2000-01-05', ARRAY['NVDA'], '{}', '{}', NULL, NULL, 3, NULL)`);
  const queue = await GET(new Request("http://local/api/ingest/gate?stage=extract&pending=true&priorityDate=2000-01-05", { headers }));
  expect(queue.status).toBe(200);
  expect(await queue.json()).toMatchObject({ gates: [
    { asOf: "2000-01-05", revision: 3, symbols: ["NVDA"] },
    { asOf: "2000-01-03", revision: 1, symbols: ["AAPL"] },
    { asOf: "2000-01-04", revision: 2, symbols: ["AMD"] },
  ], pendingGates: 3, pendingSymbols: 3 });
  expect((await db.query<{ count: number }>("SELECT count(*)::int AS count FROM scheduled_gates WHERE extracted_at IS NULL")).rows[0].count).toBe(3);
});

it("bounds the snapshot while counting the whole pending queue", async () => {
  await db.query(`INSERT INTO scheduled_gates SELECT '2000-01-01'::date + i, ARRAY['AMD'], '{}', '{}', NULL, NULL, 1, NULL FROM generate_series(0,44) AS i`);
  const body = await (await GET(new Request("http://local/api/ingest/gate?stage=extract&pending=true&priorityDate=2000-02-14", { headers }))).json();
  expect(body.gates).toHaveLength(40);
  expect(body.gates[0].asOf).toBe("2000-02-14");
  expect(body.pendingGates).toBe(45);
  expect(body.pendingSymbols).toBe(45);
});

it("keeps current-session priority when the latest weekend date has no gate", async () => {
  await db.query(`INSERT INTO scheduled_gates VALUES
    ('2000-01-03', ARRAY['AAPL'], '{}', '{}', NULL, NULL, 1, NULL),
    ('2000-01-08', ARRAY['AMD'], '{}', '{}', NULL, NULL, 2, NULL)`);
  const body = await (await GET(new Request("http://local/api/ingest/gate?stage=extract&pending=true&priorityDates=2000-01-09,2000-01-08", { headers }))).json();
  expect(body.gates.map((gate: { asOf: string }) => gate.asOf)).toEqual(["2000-01-08", "2000-01-03"]);
});

it("queues judge work only after extraction even in private stored-fact mode", async () => {
  process.env.EODHD_PRIVATE_USE = "on";
  await db.query(`INSERT INTO scheduled_gates VALUES
    ('2000-01-03', ARRAY['AAPL'], '{}', '{}', NULL, NULL, 1, NULL),
    ('2000-01-04', ARRAY['AMD'], '{}', '{}', now(), NULL, 2, NULL)`);
  const body = await (await GET(new Request("http://local/api/ingest/gate?stage=judge&pending=true", { headers }))).json();
  expect(body).toMatchObject({ gates: [{ asOf: "2000-01-04", revision: 2 }], pendingGates: 2, pendingSymbols: 2 });
});

it("accepts reconciled historical dates without requiring an exact-date score", async () => {
  await db.query("INSERT INTO scheduled_gates VALUES ('2000-01-04', ARRAY['AMD'], '{}', '{}', now(), NULL, 1, NULL)");
  const ready = async () => (await (await GET(new Request("http://local/api/ingest/gate?stage=judge&date=2000-01-04&readyForMarketDate=2000-01-03", { headers }))).json()).ready;
  expect(await ready()).toBe(false);
  await db.query("INSERT INTO reconcile_runs VALUES ('2000-01-03', now() - interval '1 hour')");
  expect(await ready()).toBe(false);
  await db.query("UPDATE reconcile_runs SET completed_at=now() WHERE as_of='2000-01-03'");
  expect(await ready()).toBe(true);
  expect((await db.query<{ count: number }>("SELECT count(*)::int AS count FROM score_results")).rows[0].count).toBe(0);
});

it.each(["extract", "judge"])("rotates %s selection past forty failed or blocked gates across leases", async (stage) => {
  await db.query(`INSERT INTO scheduled_gates SELECT '2000-01-01'::date + i, ARRAY['AMD'], '{}', '{}', CASE WHEN $1='judge' THEN now() END, NULL, 1, NULL FROM generate_series(0,40) AS i`, [stage]);
  const owner = "f677049c-d5b6-403f-b99c-cc9cf8df0e22";
  const send = (action: string, cursor?: string) => POST(new Request("http://local/api/ingest/gate", { method: "POST", headers, body: JSON.stringify({ action, stage, owner, ...(cursor ? { cursor } : {}) }) }));
  const read = async () => (await (await GET(new Request(`http://local/api/ingest/gate?stage=${stage}&pending=true&priorityDate=2099-01-01`, { headers }))).json());
  expect((await send("claim")).status).toBe(200);
  const first = await read();
  expect(first.gates).toHaveLength(40);
  expect((await send("advance", first.gates.at(-1).asOf)).status).toBe(200);
  expect((await send("release")).status).toBe(200);
  expect((await send("claim")).status).toBe(200);
  const second = await read();
  expect(second.gates[0].asOf).toBe("2000-02-10");
  expect(second.pendingGates).toBe(41);
  const prioritized = await (await GET(new Request(`http://local/api/ingest/gate?stage=${stage}&pending=true&priorityDate=2000-01-01`, { headers }))).json();
  expect(prioritized.gates[0].asOf).toBe("2000-01-01");
  const intruder = await POST(new Request("http://local/api/ingest/gate", { method: "POST", headers, body: JSON.stringify({ action: "advance", stage, owner: "f677049c-d5b6-403f-b99c-cc9cf8df0e23", cursor: "2000-02-10" }) }));
  expect(intruder.status).toBe(409);
});

it("keeps revision checks on extract receipts", async () => {
  await db.query("INSERT INTO scheduled_gates VALUES ('2000-01-04', ARRAY['AMD'], '{}', '{}', NULL, NULL, 2, NULL)");
  const consume = (revision: number) => POST(new Request("http://local/api/ingest/gate", { method: "POST", headers, body: JSON.stringify({ stage: "extract", date: "2000-01-04", revision }) }));
  expect((await consume(1)).status).toBe(409);
  expect((await consume(2)).status).toBe(200);
});

it("arbitrates leases atomically and protects release and stale-owner takeover", async () => {
  const first = "f677049c-d5b6-403f-b99c-cc9cf8df0e22";
  const second = "f677049c-d5b6-403f-b99c-cc9cf8df0e23";
  const lease = (action: string, owner: string, stage = "extract") => POST(new Request("http://local/api/ingest/gate", { method: "POST", headers, body: JSON.stringify({ action, owner, stage }) }));
  expect((await lease("claim", first)).status).toBe(200);
  expect((await lease("claim", second)).status).toBe(409);
  expect((await lease("release", second)).status).toBe(409);
  expect((await lease("claim", second, "judge")).status).toBe(200);
  await db.query("UPDATE job_runs SET started_at=now()-interval '3 hours' WHERE job='extract-capacity'");
  expect((await lease("claim", second)).status).toBe(200);
  expect((await lease("release", first)).status).toBe(409);
  expect((await lease("release", second)).status).toBe(200);
  expect((await lease("claim", first)).status).toBe(200);
});

it("keeps judge symbol cursors across owners, resets revisions and rejects stale-owner progress", async () => {
  await db.query("INSERT INTO scheduled_gates VALUES ('2000-01-04',ARRAY['AMD','NVDA','SE'],'{}','{}',now(),NULL,1,NULL)");
  const first = "f677049c-d5b6-403f-b99c-cc9cf8df0e22", second = "f677049c-d5b6-403f-b99c-cc9cf8df0e23";
  const send = (action: string, owner: string, revision = 1, symbol = "SE") => POST(new Request("http://local/api/ingest/gate", { method: "POST", headers, body: JSON.stringify({ action, stage: "judge", owner, ...(action === "page" ? { date: "2000-01-04", revision, symbol } : {}) }) }));
  const read = async () => (await (await GET(new Request("http://local/api/ingest/gate?stage=judge&date=2000-01-04&readyForMarketDate=2000-01-03", { headers }))).json());
  expect((await send("claim", first)).status).toBe(200);
  expect((await send("page", first)).status).toBe(200);
  expect((await read()).symbolCursor).toBe("SE");
  expect((await send("release", first)).status).toBe(200);
  expect((await send("claim", second)).status).toBe(200);
  expect((await read()).symbolCursor).toBe("SE");
  expect((await send("page", first, 1, "AMD")).status).toBe(409);
  expect((await send("release", first)).status).toBe(409);
  await db.query("UPDATE scheduled_gates SET revision=2 WHERE gate_date='2000-01-04'");
  expect((await read()).symbolCursor).toBeUndefined();
  expect((await send("page", second)).status).toBe(409);
  await db.query("INSERT INTO scheduled_gates VALUES ('2000-01-03',ARRAY['AMD'],'{}','{}',now(),now(),1,NULL)");
  await db.query(`UPDATE job_runs SET counts=jsonb_set(counts,'{judgeCursors,2000-01-03}','{"revision":1,"symbol":"AMD"}') WHERE job='judge-capacity'`);
  expect((await send("page", second, 2, "AMD")).status).toBe(200);
  expect((await read()).symbolCursor).toBe("AMD");
  expect((await db.query<{ progress: object }>("SELECT counts->'judgeCursors' AS progress FROM job_runs WHERE job='judge-capacity'")).rows[0].progress).toEqual({ "2000-01-04": { revision: 2, symbol: "AMD" } });
  expect((await db.query<{ symbols: string[] }>("SELECT symbols FROM scheduled_gates WHERE gate_date='2000-01-04'")).rows[0].symbols).toEqual(["AMD", "NVDA", "SE"]);
});
