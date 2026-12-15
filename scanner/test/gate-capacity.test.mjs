import { test } from "node:test";
import assert from "node:assert/strict";
import { drainGateQueue, priorityGateDate, priorityGateDates, gateTradingDay, withCapacity, capacityTimeout } from "../gate-db.mjs";

const gate = (asOf, symbols, revision = 1) => ({ asOf, symbols, revision, consumed: false });
const options = { baseUrl: "http://fixture", maxSymbols: 2, timeoutS: 300 };

for (const maxSymbols of [1, 12]) test(`judge retains symbol progress beyond forty failing pages at page size ${maxSymbols}`, async () => {
  const symbols = Array.from({ length: 40 * maxSymbols + 1 }, (_, i) => `S${String(i).padStart(3, "0")}`);
  const f = fixture([gate("2026-11-05", symbols)]);
  let progress = null;
  const read = f.read;
  f.read = async (date) => ({ ...await read(date), ...(progress?.revision === f.pending[0].revision ? { symbolCursor: progress.symbol } : {}) });
  f.advanceSymbols = async (_date, revision, symbol) => { progress = { revision, symbol }; };
  const attempts = [];
  const run = async (_opts, g) => {
    attempts.push(...g.symbols);
    const succeeded = g.symbols.includes(symbols.at(-1));
    if (succeeded) f.pending[0].symbols = f.pending[0].symbols.filter((symbol) => symbol !== symbols.at(-1));
    return { succeeded: Number(succeeded), failures: g.symbols.length - Number(succeeded) };
  };
  const first = await drainGateQueue("judge", { ...options, maxSymbols }, run, f);
  assert.equal(first.pagesAttempted, 40);
  assert.equal(first.pendingSymbols, symbols.length);
  assert.equal(progress.symbol, symbols.at(-1));
  const second = await drainGateQueue("judge", { ...options, maxSymbols }, run, f);
  assert.equal(second.pagesAttempted, 40);
  assert.equal(second.pendingSymbols, symbols.length - 1);
  assert.equal(attempts.filter((symbol) => symbol === symbols.at(-1)).length, 1);
  const beforeRevision = attempts.length;
  f.pending[0].revision = 2;
  await drainGateQueue("judge", { ...options, maxSymbols }, run, f);
  assert.equal(attempts[beforeRevision], symbols[0]);
  assert.equal(f.pending[0].symbols.length, symbols.length - 1);
});

function fixture(gates) {
  const pending = gates.map((g) => ({ ...g, symbols: [...g.symbols] }));
  return {
    pending,
    queue: async () => ({ gates: pending.filter((g) => !g.consumed).slice(0, 40).map((g) => ({ ...g, symbols: [...g.symbols] })), pendingGates: pending.filter((g) => !g.consumed).length, pendingSymbols: pending.filter((g) => !g.consumed).reduce((sum, g) => sum + g.symbols.length, 0) }),
    read: async (date) => ({ ...pending.find((g) => g.asOf === date) }),
    log: () => {},
  };
}

for (const stage of ["extract", "judge"]) test(`${stage} reaches beyond forty failed or blocked gates across bounded invocations`, async () => {
  const gates = Array.from({ length: 41 }, (_, i) => gate(new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10), [i === 40 ? "GOOD" : "BAD"]));
  const f = fixture(gates);
  let cursor = "";
  f.queue = async () => ({ gates: f.pending.filter((g) => !g.consumed).sort((a, b) => Number(b.asOf > cursor) - Number(a.asOf > cursor) || a.asOf.localeCompare(b.asOf)).slice(0, 40).map((g) => ({ ...g })), pendingGates: f.pending.filter((g) => !g.consumed).length, pendingSymbols: f.pending.filter((g) => !g.consumed).length });
  f.advance = async (date) => { cursor = date; };
  if (stage === "judge") {
    const read = f.read;
    f.read = async (date) => ({ ...await read(date), ready: date === gates[40].asOf });
  }
  const attempts = [];
  const run = async (_opts, g) => {
    attempts.push(g.asOf);
    if (g.symbols[0] === "BAD") throw new Error("poison extraction");
    f.pending[40].consumed = true;
    return { succeeded: 1 };
  };
  const first = stage === "extract" ? await drainGateQueue(stage, options, run, f).catch((error) => error.counts) : await drainGateQueue(stage, options, run, f);
  assert.ok(first.pagesAttempted <= 40);
  assert.equal(first.pendingGates, 41);
  const second = await drainGateQueue(stage, options, run, f);
  assert.ok(second.pagesAttempted <= 40);
  assert.equal(second.pendingGates, 40);
  assert.equal(attempts.filter((date) => date === gates[40].asOf).length, 1);
  assert.ok(f.pending.slice(0, 40).every((g) => !g.consumed));
});

test("extract drains current priority then dated historical gates exactly once", async () => {
  const f = fixture([gate("2026-12-04", ["AMD"]), gate("2026-11-05", ["NVDA"]), gate("2026-11-07", ["SE"])]);
  const dates = [];
  const result = await drainGateQueue("extract", options, async (_opts, g) => {
    dates.push([g.asOf, gateTradingDay(g.asOf)]);
    f.pending.find((p) => p.asOf === g.asOf).consumed = true;
    return { succeeded: 1 };
  }, f);
  assert.deepEqual(dates, [["2026-12-04", "2026-12-03"], ["2026-11-05", "2026-11-04"], ["2026-11-07", "2026-11-06"]]);
  assert.equal(result.stop, "complete");
  assert.equal(result.pendingGates, 0);
});

test("a budget stop persists the visited position without consuming failed work", async () => {
  const f = fixture([gate("2026-11-05", ["BAD"]), gate("2026-11-07", ["GOOD"])]);
  let cursor = "";
  const queue = f.queue;
  f.queue = async () => { const result = await queue(); result.gates.sort((a, b) => Number(b.asOf > cursor) - Number(a.asOf > cursor) || a.asOf.localeCompare(b.asOf)); return result; };
  f.advance = async (date) => { cursor = date; };
  await assert.rejects(drainGateQueue("extract", options, async () => { throw Object.assign(new Error("budget"), { scannerExitCode: 5 }); }, f));
  assert.equal(cursor, "2026-11-05");
  const attempted = [];
  const result = await drainGateQueue("extract", options, async (_opts, g) => {
    attempted.push(g.asOf);
    if (g.symbols[0] === "BAD") return { failures: 1 };
    f.pending[1].consumed = true;
    return { succeeded: 1 };
  }, f);
  assert.deepEqual(attempted, ["2026-11-07", "2026-11-05"]);
  assert.equal(result.pendingGates, 1);
});

test("a poison extract gate stays pending while other eligible gates complete", async () => {
  const f = fixture([gate("2026-11-05", ["BAD"]), gate("2026-11-07", ["AMD"])]);
  const attempts = [];
  const result = await drainGateQueue("extract", options, async (_opts, g) => {
    attempts.push(g.asOf);
    if (g.symbols.includes("BAD")) throw new Error("invalid evidence");
    f.pending[1].consumed = true;
    return { succeeded: 1 };
  }, f);
  assert.deepEqual(attempts, ["2026-11-05", "2026-11-07"]);
  assert.equal(result.pendingGates, 1);
  assert.equal(result.pendingSymbols, 1);
  assert.equal(result.stop, "failure");
  assert.equal(f.pending[0].consumed, false);
});

test("judge attempts each queued symbol once while paging around failures", async () => {
  const f = fixture([gate("2026-11-05", ["BAD", "AMD", "SE", "NVDA"]), gate("2026-11-07", ["TST"])]);
  const pages = [];
  const result = await drainGateQueue("judge", options, async (_opts, g) => {
    pages.push(g.symbols);
    const stored = f.pending.find((p) => p.asOf === g.asOf);
    stored.symbols = stored.symbols.filter((s) => !g.symbols.includes(s) || s === "BAD");
    stored.consumed = !stored.symbols.length;
    return { succeeded: g.symbols.filter((s) => s !== "BAD").length, failures: g.symbols.includes("BAD") ? 1 : 0 };
  }, f);
  assert.deepEqual(pages, [["BAD", "AMD"], ["SE", "NVDA"], ["TST"]]);
  assert.equal(result.pendingSymbols, 1);
  assert.equal(result.stop, "failure");
});

test("revision changes defer that gate and preserve other queue work", async () => {
  const f = fixture([gate("2026-11-05", ["AMD"]), gate("2026-11-07", ["SE"])]);
  const read = f.read;
  f.read = async (date) => ({ ...await read(date), ...(date === "2026-11-05" ? { revision: 2 } : {}) });
  const attempts = [];
  const result = await drainGateQueue("extract", options, async (_opts, g) => {
    attempts.push(g.asOf);
    f.pending[1].consumed = true;
    return { succeeded: 1 };
  }, f);
  assert.deepEqual(attempts, ["2026-11-07"]);
  assert.equal(result.pendingGates, 1);
});

for (const reason of ["budget", "deadline", "cancelled"]) test(`${reason} stops before the next gate and reports pending counts`, async () => {
  const f = fixture([gate("2026-11-05", ["AMD"]), gate("2026-11-07", ["SE"])]);
  let calls = 0;
  await assert.rejects(drainGateQueue("extract", options, async () => {
    calls++;
    throw Object.assign(new Error(reason), { scannerExitCode: 5, ...(reason === "budget" ? {} : { capacityStop: reason }) });
  }, f), (error) => error.counts.stop === reason && error.counts.pendingGates === 2 && error.counts.pendingSymbols === 2);
  assert.equal(calls, 1);
});

test("empty queues exit without an attempt and the existing 40-page bound preserves the tail", async () => {
  const empty = await drainGateQueue("extract", options, () => assert.fail("empty queue attempted"), fixture([]));
  assert.equal(empty.stop, "complete");
  const f = fixture([gate("2026-11-05", Array.from({ length: 90 }, (_, i) => `S${i}`))]);
  const result = await drainGateQueue("judge", options, async (_opts, g) => {
    f.pending[0].symbols = f.pending[0].symbols.filter((s) => !g.symbols.includes(s));
    return { succeeded: g.symbols.length };
  }, f);
  assert.equal(result.pagesAttempted, 40);
  assert.equal(result.pendingSymbols, 10);
  assert.equal(result.stop, "partial");
});

test("current priority uses the last completed real session on weekends, holidays and summer dates", () => {
  for (const date of ["2026-12-05T05:30:00Z", "2026-12-06T05:30:00Z", "2026-11-27T05:30:00Z", "2026-07-04T05:30:00Z", "2026-07-06T05:30:00Z"]) {
    const priority = priorityGateDate(new Date(date));
    assert.ok(priority <= date.slice(0, 10));
    assert.ok(![0, 6].includes(new Date(`${gateTradingDay(priority)}T00:00:00Z`).getUTCDay()));
  }
  assert.equal(gateTradingDay(priorityGateDate(new Date("2026-12-06T05:30:00Z"))), "2026-12-04");
  assert.equal(gateTradingDay(priorityGateDate(new Date("2026-11-27T05:30:00Z"))), "2026-11-25");
  assert.deepEqual(priorityGateDates(new Date("2026-12-06T05:30:00Z")), ["2026-12-06", "2026-12-05"]);
});

test("after the US close the current priority is the next gate date of that session", () => {
  assert.deepEqual(priorityGateDates(new Date("2026-12-09T22:12:00Z")), ["2026-12-10"]);
  assert.deepEqual(priorityGateDates(new Date("2026-12-09T23:59:00Z")), ["2026-12-10"]);
  assert.deepEqual(priorityGateDates(new Date("2026-12-10T00:30:00Z")), ["2026-12-10"]);
  assert.deepEqual(priorityGateDates(new Date("2026-12-09T12:00:00Z")), ["2026-12-09"]);
});

test("deadline and cancellation block new calls and clip call timeouts", () => {
  assert.throws(() => capacityTimeout({ ...options, capacity: { deadline: Date.now() - 1 } }), (error) => error.capacityStop === "deadline");
  assert.throws(() => capacityTimeout({ ...options, capacity: { deadline: Date.now() + 10000, cancelled: true } }), (error) => error.capacityStop === "cancelled");
  assert.ok(capacityTimeout({ ...options, capacity: { deadline: Date.now() + 70000 } }) <= 10);
});

test("unreconciled judge gates defer without blocking another ready gate", async () => {
  const f = fixture([gate("2026-11-05", ["AMD"]), gate("2026-11-07", ["SE"])]);
  const read = f.read;
  f.read = async (date) => ({ ...await read(date), ready: date !== "2026-11-05" });
  const attempted = [];
  const result = await drainGateQueue("judge", options, async (_opts, g) => {
    attempted.push(g.asOf);
    f.pending[1].consumed = true;
    return { succeeded: 1 };
  }, f);
  assert.deepEqual(attempted, ["2026-11-07"]);
  assert.equal(result.pendingGates, 1);
  assert.equal(result.stop, "partial");
});

test("a contending runner makes no work call and release runs after failures", async () => {
  const previous = globalThis.fetch, token = process.env.INGEST_TOKEN;
  process.env.INGEST_TOKEN = "fixture";
  const actions = [];
  try {
    globalThis.fetch = async (_url, init) => {
      actions.push(JSON.parse(init.body).action);
      return Response.json({ error: "busy" }, { status: 409 });
    };
    await assert.rejects(withCapacity("extract", options, () => assert.fail("contending runner started")), /claim HTTP 409/);
    globalThis.fetch = async (_url, init) => {
      actions.push(JSON.parse(init.body).action);
      return Response.json({ deadline: new Date(Date.now() + 7200000).toISOString() });
    };
    await assert.rejects(withCapacity("extract", options, async () => { throw new Error("fixture failure"); }), /fixture failure/);
    assert.deepEqual(actions, ["claim", "claim", "release"]);
  } finally {
    globalThis.fetch = previous;
    if (token === undefined) delete process.env.INGEST_TOKEN; else process.env.INGEST_TOKEN = token;
  }
});
