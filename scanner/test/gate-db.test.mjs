import { test } from "node:test";
import assert from "node:assert/strict";
import { gateFixtureServer } from "./gate-fixture.mjs";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drainGateQueue, gateTradingDay } from "../gate-db.mjs";

const failedGateWithSkip = (departed) => {
  const gate = { asOf: "2026-10-05", revision: 1, symbols: ["AMD", "ROKU"], consumed: false };
  const queue = async () => ({ gates: [gate], pendingGates: 1, pendingSymbols: 2 });
  const read = async () => gate;
  const run = async () => { throw Object.assign(new Error("model failed"), { scannerExitCode: 1, counts: { skipped: 1, departed } }); };
  return drainGateQueue("extract", {}, run, { queue, read, log: () => {} });
};

test("an unchanged skip keeps a failed gate drain from throwing", async () => {
  const counts = await failedGateWithSkip(0);
  assert.equal(counts.skipped, 1);
  assert.equal(counts.failures, 1);
});

test("a departed skip does not keep a failed gate drain from throwing", async () => {
  await assert.rejects(failedGateWithSkip(1), (error) => {
    assert.equal(error.scannerExitCode, 1);
    assert.equal(error.counts.skipped, 1);
    assert.equal(error.counts.failures, 1);
    return true;
  });
});

test("a pending scheduled gate keeps its original market date on a later retry", () => {
  // Summer time: detect runs at 23:35 UTC, so the gate date is the session day.
  assert.equal(gateTradingDay("2026-10-06"), "2026-10-06");
  assert.equal(gateTradingDay("2026-10-10"), "2026-10-09");
  assert.equal(gateTradingDay("2026-10-14"), "2026-10-14");
  // Winter time: detect runs at 00:35 UTC, so the gate date is the day after the session.
  assert.equal(gateTradingDay("2026-11-04"), "2026-11-03");
  assert.equal(gateTradingDay("2026-11-09"), "2026-11-06");
});

test("an empty database gate exits extract and judge with zero model calls", async () => {
  const requests = [];
  const server = gateFixtureServer((request, response) => {
    requests.push(`${request.method} ${request.url}`);
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify(request.method === "GET" ? { asOf: new Date().toISOString().slice(0, 10), symbols: [], reasons: {}, accessions: {}, revision: 1 } : { recorded: true }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const run = (script) => new Promise((resolve) => {
    const child = spawn(process.execPath, [new URL(`../${script}`, import.meta.url).pathname, "--gate-from-db", "--base-url", base], {
      env: { ...process.env, INGEST_TOKEN: "test-token", SCAN_OUT_DIR: mkdtempSync(join(tmpdir(), "f3-gate-")) },
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("close", (code) => resolve({ code, stderr }));
  });
  try {
    for (const script of ["run-extract.mjs", "run-judge.mjs"]) {
      const result = await run(script);
      assert.equal(result.code, 0, result.stderr);
      assert.match(result.stderr, /nothing changed; 0 model calls/);
    }
    assert.equal(requests.filter((request) => request === "POST /api/ingest/gate").length, 2);
    assert.equal(requests.filter((request) => request === "POST /api/ingest/job-runs").length, 4);
    assert.ok(requests.every((request) => request.includes("/api/ingest/gate") || request.includes("/api/ingest/job-runs")));
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

test("gateTradingDay skips a market holiday", () => {
  assert.equal(gateTradingDay("2026-11-27"), "2026-11-25");
  assert.equal(gateTradingDay("2026-07-06"), "2026-07-06");
  assert.equal(gateTradingDay("2026-07-04"), "2026-07-02");
});
