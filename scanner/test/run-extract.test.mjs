import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArgs, parseClaudeEnvelope, addUsage, postTicker, materialChange, loadRuntimeUniverse, callAgentNoTools } from "../run-extract.mjs";
import { spawn, spawnSync } from "node:child_process";
import { gateFixtureServer } from "./gate-fixture.mjs";
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dailyTokenCeiling } from "../ai-budget.mjs";
import { gateTradingDay, priorityGateDates } from "../gate-db.mjs";

const envelope = (over = {}) => JSON.stringify({ type: "result", is_error: false, result: "{}", num_turns: 1, total_cost_usd: 0.012, usage: { input_tokens: 5, output_tokens: 6, cache_read_input_tokens: 7, cache_creation_input_tokens: 8 }, modelUsage: { "claude-haiku-4-5": {} }, permission_denials: [], ...over });

test("claude defaults to haiku, codex has no default, and --force parses", () => {
  assert.equal(parseArgs([]).model, "haiku");
  assert.equal(parseArgs(["--model", "sonnet"]).model, "sonnet");
  assert.equal(parseArgs(["--agent", "codex"]).model, null);
  assert.equal(parseArgs([]).force, false);
  assert.equal(parseArgs(["--force"]).force, true);
});

test("daily ceiling defaults off and rejects invalid values", () => {
  assert.equal(dailyTokenCeiling({}), 0);
  assert.equal(dailyTokenCeiling({ AI_DAILY_TOKEN_CEILING: "25000" }), 25000);
  assert.throws(() => dailyTokenCeiling({ AI_DAILY_TOKEN_CEILING: "-1" }), /nonnegative integer/);
});

test("envelope gives text, model, usage and cost", () => {
  const r = parseClaudeEnvelope(envelope(), "haiku");
  assert.equal(r.text, "{}");
  assert.equal(r.model, "claude-haiku-4-5");
  assert.deepEqual(r.usage, { inputTokens: 5, outputTokens: 6, cacheReadTokens: 7, cacheCreationTokens: 8, turns: 1 });
  assert.equal(r.costUsd, 0.012);
});

test("more than one turn or a permission denial is rejected as tool use", () => {
  assert.throws(() => parseClaudeEnvelope(envelope({ num_turns: 2 }), "haiku"), /tool use is not allowed/);
  assert.throws(() => parseClaudeEnvelope(envelope({ permission_denials: [{ tool_name: "WebFetch" }] }), "haiku"), /tool use is not allowed/);
});

test("error envelopes and non-JSON fail", () => {
  assert.throws(() => parseClaudeEnvelope(envelope({ is_error: true, result: "rate limited" }), "haiku"), (e) => e.exitCode === 5);
  assert.throws(() => parseClaudeEnvelope(JSON.stringify({ type: "error", error: { type: "overloaded_error" } }), "haiku"), (e) => e.exitCode === 5);
  assert.throws(() => parseClaudeEnvelope("not json", "haiku"), /not JSON/);
});

test("addUsage sums and keeps never-reported fields null", () => {
  const a = { inputTokens: 1, outputTokens: null, cacheReadTokens: null, cacheCreationTokens: null, turns: 1 };
  const b = { inputTokens: 2, outputTokens: null, cacheReadTokens: 3, cacheCreationTokens: null, turns: 1 };
  assert.deepEqual(addUsage(a, b), { inputTokens: 3, outputTokens: null, cacheReadTokens: 3, cacheCreationTokens: null, turns: 2 });
});

test("a quiet gate exits before token lookup or model call", () => {
  const dir = mkdtempSync(join(tmpdir(), "extract-gate-"));
  const file = join(dir, "gate.json"); writeFileSync(file, JSON.stringify({ symbols: [] }));
  const run = spawnSync(process.execPath, [new URL("../run-extract.mjs", import.meta.url).pathname, "--symbols-file", file], { env: { ...process.env, INGEST_TOKEN: "", SCAN_OUT_DIR: dir }, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stderr, /nothing changed; 0 model calls/);
});

test("a live quiet gate records one completed extract run", async () => {
  const dir = mkdtempSync(join(tmpdir(), "extract-job-run-"));
  const file = join(dir, "gate.json"); writeFileSync(file, JSON.stringify({ symbols: [] }));
  const events = [];
  const server = gateFixtureServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      if (req.url === "/api/ingest/job-runs" && req.method === "POST") events.push({ auth: req.headers.authorization, ...JSON.parse(body) });
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ recorded: true }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const result = await new Promise((resolve) => {
      const child = spawn(process.execPath, [new URL("../run-extract.mjs", import.meta.url).pathname, "--symbols-file", file, "--base-url", base],
        { env: { ...process.env, INGEST_TOKEN: "test", SCAN_OUT_DIR: dir } });
      let stderr = "";
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.on("close", (code) => resolve({ code, stderr }));
    });
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(events.map((event) => event.action), ["start", "finish"]);
    assert.equal(events[0].runId, events[1].runId);
    assert.equal(events[1].status, "ok");
    assert.ok(events.every((event) => event.auth === "Bearer test"));
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

test("daily ceiling stops before a second model call with exit 5", () => {
  const dir = mkdtempSync(join(tmpdir(), "extract-ceiling-"));
  const bundles = join(dir, "bundles"); mkdirSync(bundles);
  for (const symbol of ["NVDA", "AMD"]) writeFileSync(join(bundles, `${symbol}.json`), JSON.stringify({ symbol, documents: [], facts: [{ key: "dummy", asOf: "2026-10-01", value: 1 }] }));
  const gate = join(dir, "gate.json"); writeFileSync(gate, JSON.stringify({ symbols: ["NVDA", "AMD"] }));
  const cli = join(dir, "claude");
  writeFileSync(cli, `#!/usr/bin/env node
const fs = require("fs"); const p = fs.readFileSync(0, "utf8"); const symbol = p.match(/Company: [^\\n]+ \\(([A-Z]+)\\)/)[1];
fs.appendFileSync(${JSON.stringify(join(dir, "calls"))}, symbol + "\\n");
const fundamentals = Object.fromEntries(["revenueAccelerating","revenueDeclining","epsBeat","guidanceRaised","guidanceCut","productCatalyst","insiderOrInstitutionalBuying","narrativeChanged"].map(k => [k, null]));
process.stdout.write(JSON.stringify({ is_error:false, result:JSON.stringify({ symbol, fundamentals, evidence:[], confidence:"low" }), num_turns:1, total_cost_usd:0.01, usage:{input_tokens:10,output_tokens:10}, modelUsage:{haiku:{}} }));
`);
  chmodSync(cli, 0o755);
  const run = spawnSync(process.execPath, [new URL("../run-extract.mjs", import.meta.url).pathname, "--dry-run", "--symbols-file", gate, "--bundle-dir", bundles, "--as-of", "2026-10-05"], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, INGEST_TOKEN: "", SCAN_OUT_DIR: dir, AI_DAILY_TOKEN_CEILING: "15" }, encoding: "utf8" });
  assert.equal(run.status, 5, run.stderr);
  assert.match(run.stderr, /DAILY TOKEN CEILING: 20\/15 tokens after 1 tickers/);
  assert.equal(readFileSync(join(dir, "calls"), "utf8").trim().split("\n").length, 1);
});

test("the live extractor accepts an instrument supplied by the database universe endpoint", async () => {
  const previous = globalThis.fetch;
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, "http://web/api/ingest/universe");
      assert.equal(options.headers.Authorization, "Bearer token");
      return Response.json({ instruments: [{ symbol: "F7ZZ", name: "New Company", sector: "Biotech", tier: null }], endedMembers: [{ symbol: "ROKU", leftOn: "2026-11-09" }] });
    };
    assert.deepEqual(await loadRuntimeUniverse("http://web", "token"), { instruments: [{ symbol: "F7ZZ", name: "New Company", sector: "Biotech", tier: null }], endedMembers: [{ symbol: "ROKU", leftOn: "2026-11-09" }] });
  } finally { globalThis.fetch = previous; }
});

test("haiku escalation is limited to material changes", () => {
  assert.equal(materialChange({ fundamentals: { guidanceCut: true } }), true);
  assert.equal(materialChange({ fundamentals: { revenueDeclining: true } }), true);
  assert.equal(materialChange({ fundamentals: { guidanceCut: false, narrativeChanged: false }, evidence: [] }), false);
});

test("three gated tickers make three model calls and a partial database gate stays pending", async () => {
  const dir = mkdtempSync(join(tmpdir(), "extract-three-"));
  const bundles = join(dir, "bundles"); mkdirSync(bundles);
  const symbols = ["NVDA", "AMD", "AVGO"];
  for (const symbol of symbols) writeFileSync(join(bundles, `${symbol}.json`), JSON.stringify({ symbol, documents: [], facts: [{ key: "dummy", asOf: "2026-10-01", value: 1 }] }));
  const gate = join(dir, "gate.json"); writeFileSync(gate, JSON.stringify({ symbols }));
  const cli = join(dir, "claude");
  writeFileSync(cli, `#!/usr/bin/env node
if (require("fs").existsSync(${JSON.stringify(join(dir, "fake.cjs"))})) { require(${JSON.stringify(join(dir, "fake.cjs"))}); return; }
const fs = require("fs"); const p = fs.readFileSync(0, "utf8"); const symbol = p.match(/Company: [^\\n]+ \\(([A-Z]+)\\)/)[1];
fs.appendFileSync(${JSON.stringify(join(dir, "calls"))}, symbol + "\\n");
const fundamentals = Object.fromEntries(["revenueAccelerating","revenueDeclining","epsBeat","guidanceRaised","guidanceCut","productCatalyst","insiderOrInstitutionalBuying","narrativeChanged"].map(k => [k, null]));
process.stdout.write(JSON.stringify({ is_error:false, result:JSON.stringify({ symbol, fundamentals, evidence:[], confidence:"low" }), num_turns:1, total_cost_usd:0.01, usage:{input_tokens:10,output_tokens:10}, modelUsage:{haiku:{}} }));
`);
  chmodSync(cli, 0o755);
  const run = spawnSync(process.execPath, [new URL("../run-extract.mjs", import.meta.url).pathname, "--dry-run", "--symbols-file", gate, "--bundle-dir", bundles, "--as-of", "2026-10-05"], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, INGEST_TOKEN: "", SCAN_OUT_DIR: dir }, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(readFileSync(join(dir, "calls"), "utf8").trim().split("\n"), symbols);
  assert.match(run.stderr, /totals: 3 model calls/);
  let consumed = 0;
  const server = gateFixtureServer((req, res) => {
    const url = new URL(req.url, "http://local");
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/api/ingest/gate" && req.method === "GET") return res.end(JSON.stringify({ asOf: "2026-10-05", symbols: ["NVDA", "MISSING", "ROKU"], revision: 1, reasons: {}, accessions: {}, consumed: false }));
    if (url.pathname === "/api/ingest/gate" && req.method === "POST") { consumed++; return res.end(JSON.stringify({ recorded: true })); }
    if (url.pathname === "/api/ingest/universe") return res.end(JSON.stringify({ instruments: [{ symbol: "NVDA", name: "Nvidia", sector: "Tech" }, { symbol: "MISSING", name: "Missing", sector: "Tech" }] }));
    if (url.pathname === "/api/ingest/extraction-runs") return res.end(JSON.stringify(req.method === "GET" ? { skip: false } : { recorded: true }));
    if (url.pathname === "/api/ingest/ai-budget" || url.pathname === "/api/ingest/scan") return res.end(JSON.stringify({ recorded: true }));
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "not found" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const partial = await new Promise((resolve) => {
      const child = spawn(process.execPath, [new URL("../run-extract.mjs", import.meta.url).pathname, "--gate-from-db", "--bundle-dir", bundles, "--base-url", base, "--as-of", "2026-10-05"], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, INGEST_TOKEN: "test", ANTHROPIC_API_KEY: "test", SCAN_OUT_DIR: dir } });
      let stderr = "";
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.on("close", (code) => resolve({ code, stderr }));
    });
    assert.equal(partial.code, 0, partial.stderr);
    assert.equal(consumed, 0);
    assert.match(partial.stderr, /WARN ROKU: not in instruments table/);
    assert.match(partial.stderr, /MISSING: WARN/);
    assert.match(partial.stderr, /ok 1, skipped 0, failed 2/);
  } finally { await new Promise((resolve) => server.close(resolve)); }
  await checkPeriodRetries(dir, bundles);
});

test("an all-stale gate warns, counts the symbol and exits cleanly", () => {
  const dir = mkdtempSync(join(tmpdir(), "extract-stale-"));
  const bundles = join(dir, "bundles"); mkdirSync(bundles);
  const args = [new URL("../run-extract.mjs", import.meta.url).pathname, "--dry-run", "--bundle-dir", bundles, "--as-of", "2026-10-05"];
  const env = { ...process.env, INGEST_TOKEN: "", SCAN_OUT_DIR: dir };
  const allFailed = spawnSync(process.execPath, [...args, "--only", "ZZZZ"], { env, encoding: "utf8" });
  assert.equal(allFailed.status, 0, allFailed.stderr);
  assert.match(allFailed.stderr, /WARN ZZZZ: not in instruments table/);
  assert.match(allFailed.stderr, /ok 0, skipped 0, failed 1/);
});

test("the database extract gate skips ended members and retains other failures", async () => {
  const dir = mkdtempSync(join(tmpdir(), "extract-db-gate-"));
  const bundles = join(dir, "bundles"); mkdirSync(bundles);
  writeFileSync(join(bundles, "AMD.json"), JSON.stringify({ symbol: "AMD", documents: [], facts: [] }));
  let gateSymbols = ["AMD", "NVDA", "ROKU"], consumed = 0;
  const server = gateFixtureServer((req, res) => {
    const url = new URL(req.url, "http://local");
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/api/ingest/gate" && req.method === "GET") return res.end(JSON.stringify({ asOf: "2026-10-05", symbols: gateSymbols, revision: 1, reasons: {}, accessions: {}, consumed: false }));
    if (url.pathname === "/api/ingest/gate" && req.method === "POST") { consumed++; return res.end(JSON.stringify({ recorded: true })); }
    if (url.pathname === "/api/ingest/universe") return res.end(JSON.stringify({ instruments: [{ symbol: "AMD", name: "AMD", sector: "Tech" }, { symbol: "NVDA", name: "Nvidia", sector: "Tech" }], endedMembers: [{ symbol: "ROKU", leftOn: "2026-11-09" }] }));
    if (url.pathname === "/api/ingest/extraction-runs") return res.end(JSON.stringify({ skip: true }));
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "not found" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const args = [new URL("../run-extract.mjs", import.meta.url).pathname, "--gate-from-db", "--agent", "codex", "--bundle-dir", bundles, "--base-url", base, "--as-of", "2026-10-05"];
    const run = () => new Promise((resolve) => {
      const child = spawn(process.execPath, args, { env: { ...process.env, INGEST_TOKEN: "test", SCAN_OUT_DIR: dir } });
      let stderr = "";
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.on("close", (code) => resolve({ code, stderr }));
    });
    const partial = await run();
    assert.equal(partial.code, 0, partial.stderr);
    assert.equal(consumed, 0);
    assert.match(partial.stderr, /SKIP ROKU: left universe 2026-11-09/);
    assert.match(partial.stderr, /NVDA: WARN/);
    gateSymbols = ["AMD", "ROKU"];
    const completed = await run();
    assert.equal(completed.code, 0, completed.stderr);
    assert.match(completed.stderr, /skipped 2, failed 0/);
    assert.equal(consumed, 1);
    gateSymbols = ["ROKU", "ZZZZ"];
    const mixed = await run();
    assert.equal(mixed.code, 0, mixed.stderr);
    assert.match(mixed.stderr, /SKIP ROKU: left universe 2026-11-09/);
    assert.match(mixed.stderr, /WARN ZZZZ: not in instruments table/);
    assert.match(mixed.stderr, /skipped 1, failed 1/);
    assert.equal(consumed, 1);
    gateSymbols = ["ZZZZ"];
    const unknown = await run();
    assert.equal(unknown.code, 0, unknown.stderr);
    assert.match(unknown.stderr, /WARN ZZZZ: not in instruments table/);
    assert.match(unknown.stderr, /skipped 0, failed 1/);
    assert.equal(consumed, 1);
    gateSymbols = ["ROKU"];
    const allLeft = await run();
    assert.equal(allLeft.code, 0, allLeft.stderr);
    assert.match(allLeft.stderr, /skipped 1, failed 0/);
    assert.equal(consumed, 2);
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

test("a departed symbol does not hide a failed extraction in manual or database gate mode", async () => {
  const dir = mkdtempSync(join(tmpdir(), "extract-left-failure-"));
  const bundles = join(dir, "bundles"); mkdirSync(bundles);
  const symbolsFile = join(dir, "gate.json");
  writeFileSync(symbolsFile, JSON.stringify({ symbols: ["ROKU", "AMD"] }));
  let completed = 0;
  const server = gateFixtureServer((req, res) => {
    const url = new URL(req.url, "http://local");
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/api/ingest/gate" && req.method === "GET") return res.end(JSON.stringify({ asOf: "2026-10-05", symbols: ["ROKU", "AMD"], revision: 1, reasons: {}, accessions: {}, consumed: false }));
    if (url.pathname === "/api/ingest/gate" && req.method === "POST") { completed++; return res.end(JSON.stringify({ recorded: true })); }
    if (url.pathname === "/api/ingest/universe") return res.end(JSON.stringify({ instruments: [{ symbol: "AMD", name: "AMD", sector: "Tech" }], endedMembers: [{ symbol: "ROKU", leftOn: "2026-11-09" }] }));
    return res.end(JSON.stringify({ recorded: true }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const script = new URL("../run-extract.mjs", import.meta.url).pathname;
    const run = (args) => new Promise((resolve) => {
      const child = spawn(process.execPath, [script, "--agent", "codex", "--bundle-dir", bundles, "--base-url", base, ...args], { env: { ...process.env, INGEST_TOKEN: "test", SCAN_OUT_DIR: dir } });
      let stderr = "";
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.on("close", (code) => resolve({ code, stderr }));
    });
    const manual = await run(["--symbols-file", symbolsFile, "--as-of", "2026-10-05"]);
    assert.equal(manual.code, 1, manual.stderr);
    assert.match(manual.stderr, /SKIP ROKU: left universe 2026-11-09/);
    assert.match(manual.stderr, /skipped 1, failed 1/);
    const queued = await run(["--gate-from-db"]);
    assert.equal(queued.code, 1, queued.stderr);
    assert.match(queued.stderr, /"skipped":1,"failures":1/);
    assert.match(queued.stderr, /gate failures; work remains pending|"stop":"failure"/);
    assert.equal(completed, 0);
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

test("a fake Claude five-hour cutoff stops extraction with exit 5 and no retry", () => {
  const dir = mkdtempSync(join(tmpdir(), "extract-cutoff-"));
  const bundles = join(dir, "bundles"); mkdirSync(bundles);
  writeFileSync(join(bundles, "NVDA.json"), JSON.stringify({ symbol: "NVDA", documents: [], facts: [{ key: "dummy", asOf: "2026-10-01", value: 1 }] }));
  const gate = join(dir, "gate.json"); writeFileSync(gate, JSON.stringify({ symbols: ["NVDA"] }));
  const cli = join(dir, "claude");
  writeFileSync(cli, `#!/usr/bin/env node
const fs = require("fs"); fs.appendFileSync(${JSON.stringify(join(dir, "calls"))}, "call\\n");
process.stdout.write(JSON.stringify({ is_error: true, result: "5-hour usage limit reached; resets at 2026-10-07T15:00:00Z" }));
`);
  chmodSync(cli, 0o755);
  const run = spawnSync(process.execPath, [new URL("../run-extract.mjs", import.meta.url).pathname, "--dry-run", "--symbols-file", gate, "--bundle-dir", bundles, "--as-of", "2026-10-05"], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, INGEST_TOKEN: "", SCAN_OUT_DIR: dir }, encoding: "utf8" });
  assert.equal(run.status, 5, run.stderr);
  assert.match(run.stderr, /ANTHROPIC CUTOFF: 5h resets 2026-10-07T15:00:00.000Z after 0 tickers/);
  assert.equal(readFileSync(join(dir, "calls"), "utf8").trim().split("\n").length, 1);
});

test("a nonzero Claude CLI exit with 429 on stderr is a cutoff", async () => {
  const dir = mkdtempSync(join(tmpdir(), "extract-429-"));
  const cli = join(dir, "claude");
  writeFileSync(cli, "#!/bin/sh\necho 'HTTP 429 too many requests' >&2\nexit 1\n");
  chmodSync(cli, 0o755);
  const oldPath = process.env.PATH;
  process.env.PATH = `${dir}:${oldPath}`;
  try { await assert.rejects(callAgentNoTools({ agent: "claude", model: "haiku", timeoutS: 5, budgetUsd: 0.5 }, "prompt", dir), (e) => e.exitCode === 5 && e.cutoff.window === "rate limit"); }
  finally { process.env.PATH = oldPath; }
});

test("postTicker stores one ticker per call with macro=skip and reports failure", async () => {
  const calls = [];
  const real = globalThis.fetch;
  const logs = [];
  try {
    globalThis.fetch = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return new Response("{}", { status: calls.length === 2 ? 500 : 200 }); };
    const opts = { baseUrl: "http://x", agent: "claude" };
    const out = (symbol) => ({ symbol });
    assert.equal(await postTicker(opts, "t", { asOf: "2026-10-05", model: "m", output: out("NVDA") }, (m) => logs.push(m)), true);
    assert.equal(await postTicker(opts, "t", { asOf: "2026-10-05", model: "m", output: out("AMD") }, (m) => logs.push(m)), false);
    assert.equal(calls[0].url, "http://x/api/ingest/scan?macro=skip");
    assert.deepEqual(calls.map((c) => c.body.tickers.map((t) => t.symbol)), [["NVDA"], ["AMD"]]);
    assert.notEqual(calls[0].body.runId, calls[1].body.runId);
    assert.equal(calls[0].body.runner.dataMode, "real");
    assert.equal(await postTicker({ ...opts, bundleDir: "/tmp/sample" }, "t", { asOf: "2026-10-05", model: "m", output: out("TSLA") }, () => {}), true);
    assert.equal(calls[2].body.runner.dataMode, "sample");
    assert.match(logs[1], /AMD: POST failed: HTTP 500/);
    globalThis.fetch = async () => { throw new Error("boom"); };
    assert.equal(await postTicker(opts, "t", { asOf: "2026-10-05", model: "m", output: out("X") }, (m) => logs.push(m)), false);
  } finally { globalThis.fetch = real; }
});

test("unknown token usage has a conservative local floor", async () => {
  const { unknownUsageTokens } = await import("../run-extract.mjs");
  assert.equal(unknownUsageTokens({}), 20000);
  assert.equal(unknownUsageTokens({ AI_UNKNOWN_USAGE_TOKENS: "24000" }), 24000);
  assert.throws(() => unknownUsageTokens({ AI_UNKNOWN_USAGE_TOKENS: "0" }));
});

test("the live queue prioritizes current evidence, retains a poison gate and skips applied inputs without billing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "extract-capacity-"));
  const currentDate = priorityGateDates()[0];
  const gates = [
    { asOf: "2026-11-05", symbols: ["FAIL"], revision: 1, consumed: false },
    { asOf: "2026-11-07", symbols: ["AMD"], revision: 2, consumed: false },
    { asOf: currentDate, symbols: ["NVDA"], revision: 3, consumed: false },
  ];
  const bundles = [], consumed = [], modelRequests = [];
  const server = gateFixtureServer(async (req, res) => {
    const url = new URL(req.url, "http://local");
    let text = "";
    for await (const chunk of req) text += chunk;
    const body = text ? JSON.parse(text) : null;
    const send = (value) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(value)); };
    if (url.pathname === "/api/ingest/gate" && req.method === "GET") {
      if (url.searchParams.get("pending") === "true") {
        const priority = url.searchParams.get("priorityDates").split(",");
        const pending = gates.filter((g) => !g.consumed).sort((a, b) => Number(priority.includes(b.asOf)) - Number(priority.includes(a.asOf)) || a.asOf.localeCompare(b.asOf));
        return send({ gates: pending, pendingGates: pending.length, pendingSymbols: pending.reduce((sum, g) => sum + g.symbols.length, 0) });
      }
      return send({ ...gates.find((g) => g.asOf === url.searchParams.get("date")), reasons: { NVDA: ["catalyst review due"] }, accessions: {} });
    }
    if (url.pathname === "/api/ingest/gate" && req.method === "POST") {
      const g = gates.find((item) => item.asOf === body.date);
      assert.equal(body.revision, g.revision);
      consumed.push(body.date);
      g.consumed = true;
      return send({ recorded: true });
    }
    if (url.pathname === "/api/ingest/universe") return send({ instruments: ["FAIL", "AMD", "NVDA"].map((symbol) => ({ symbol, name: symbol, sector: "Tech" })) });
    if (url.pathname.startsWith("/api/ingest/bundle/")) {
      const symbol = url.pathname.split("/").at(-1);
      bundles.push({ symbol, asOf: url.searchParams.get("asOf") });
      if (symbol === "FAIL") { res.statusCode = 404; return send({ error: "missing bundle" }); }
      return send({ symbol, documents: [], facts: [] });
    }
    if (url.pathname === "/api/ingest/extraction-runs") return send({ skip: true });
    if (["/api/ingest/ai-budget", "/api/ingest/scan"].includes(url.pathname)) modelRequests.push(url.pathname);
    return send({ recorded: true });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const result = await new Promise((resolve) => {
      const child = spawn(process.execPath, [new URL("../run-extract.mjs", import.meta.url).pathname, "--gate-from-db", "--base-url", `http://127.0.0.1:${server.address().port}`], { env: { ...process.env, INGEST_TOKEN: "fixture", ANTHROPIC_API_KEY: "fixture", SCAN_OUT_DIR: dir } });
      let stderr = "";
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.on("close", (code) => resolve({ code, stderr }));
    });
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(consumed, [currentDate, "2026-11-07"]);
    assert.equal(bundles[0].asOf, gateTradingDay(currentDate));
    assert.equal(bundles.find((b) => b.symbol === "AMD").asOf, "2026-11-06");
    assert.equal(bundles.filter((b) => b.symbol === "FAIL").length, 2);
    assert.equal(gates[0].consumed, false);
    assert.deepEqual(modelRequests, []);
    assert.match(result.stderr, /"pendingGates":1,"pendingSymbols":1,"stop":"failure"/);
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

async function checkPeriodRetries(dir, bundles) {
  const symbols = ["NVDA", "AMD"];
  const quote = "EPS did not beat expectations.";
  for (const symbol of symbols) writeFileSync(join(bundles, `${symbol}.json`), JSON.stringify({ symbol, documents: [{ url: "https://sec.gov/earnings", publishedAt: "2026-10-01", displayAllowed: true, excerpt: quote }], facts: [] }));
  const fake = join(dir, "fake.cjs");
  writeFileSync(fake, `
const fs = require("fs");
const prompt = fs.readFileSync(0, "utf8");
const symbol = prompt.match(/Company: [^\\n]+ \\(([A-Z]+)\\)/)[1];
fs.appendFileSync(${JSON.stringify(join(dir, "period-calls"))}, JSON.stringify({ symbol, prompt }) + "\\n");
const fundamentals = Object.fromEntries(["revenueAccelerating","revenueDeclining","epsBeat","guidanceRaised","guidanceCut","productCatalyst","insiderOrInstitutionalBuying","narrativeChanged"].map(k => [k, null]));
fundamentals.epsBeat = false;
const fiscalPeriod = symbol === "AMD" || !prompt.includes("Correction:") ? "x".repeat(41) : "Q3 FY2026";
const evidence = [{ claim: "fundamentals.epsBeat", url: "https://sec.gov/earnings", publishedAt: "2026-10-01", fiscalPeriod, quote: "EPS did not beat expectations." }];
process.stdout.write(JSON.stringify({ is_error:false, result:JSON.stringify({ symbol, fundamentals, evidence, confidence:"low" }), num_turns:1, total_cost_usd:0.01, usage:{input_tokens:10,output_tokens:10}, modelUsage:{haiku:{}} }));
`);
  let consumed = 0;
  const runs = [], scans = [], budgets = [], applied = new Set();
  const skipKey = (entry) => JSON.stringify([entry.symbol, entry.agent, entry.inputHash]);
  const server = gateFixtureServer(async (req, res) => {
    const url = new URL(req.url, "http://local");
    let body = "";
    for await (const chunk of req) body += chunk;
    const data = body ? JSON.parse(body) : null;
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/api/ingest/gate" && req.method === "GET") return res.end(JSON.stringify({ asOf: "2026-10-05", symbols, revision: 1, reasons: {}, accessions: {}, consumed: false }));
    if (url.pathname === "/api/ingest/gate") { consumed++; return res.end(JSON.stringify({ recorded: true })); }
    if (url.pathname === "/api/ingest/universe") return res.end(JSON.stringify({ instruments: symbols.map((symbol) => ({ symbol, name: symbol, sector: "Tech" })) }));
    if (url.pathname === "/api/ingest/extraction-runs" && req.method === "GET") return res.end(JSON.stringify({ skip: applied.has(skipKey(Object.fromEntries(url.searchParams))) }));
    if (url.pathname === "/api/ingest/extraction-runs") {
      runs.push(data);
      if (data.status === "ok" && data.applied) applied.add(skipKey(data));
      return res.end(JSON.stringify({ recorded: true }));
    }
    if (url.pathname === "/api/ingest/ai-budget") {
      budgets.push(data);
      return res.end(JSON.stringify({ id: `budget-${budgets.length}`, recorded: true }));
    }
    if (url.pathname === "/api/ingest/scan") { scans.push(data); return res.end(JSON.stringify({ recorded: true })); }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "not found" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const run = () => new Promise((resolve) => {
      const child = spawn(process.execPath, [new URL("../run-extract.mjs", import.meta.url).pathname, "--gate-from-db", "--bundle-dir", bundles, "--base-url", base], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, INGEST_TOKEN: "test", SCAN_OUT_DIR: dir, AI_DAILY_TOKEN_CEILING: "0" } });
      let stderr = "";
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.on("close", (code) => resolve({ code, stderr }));
    });
    const first = await run();
    assert.equal(first.code, 0, first.stderr);
    assert.match(first.stderr, /ok 1, skipped 0, failed 1/);
    const second = await run();
    assert.equal(second.code, 0, second.stderr);
    assert.match(second.stderr, /ok 0, skipped 1, failed 1/);
    assert.equal(consumed, 0);
    const calls = readFileSync(join(dir, "period-calls"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
    assert.equal(calls.filter((call) => call.symbol === "NVDA").length, 2);
    assert.equal(calls.filter((call) => call.symbol === "AMD").length, 4);
    for (const call of calls.filter((call) => call.prompt.includes("Correction:"))) {
      assert.match(call.prompt, /fiscalPeriod must be 1–40 characters/);
      assert.match(call.prompt, /Preserve evidence quotes exactly/);
    }
    assert.equal(scans.length, 1);
    assert.equal(scans[0].asOf, "2026-10-05");
    assert.equal(scans[0].tickers[0].evidence[0].fiscalPeriod, "Q3 FY2026");
    assert.equal(scans[0].tickers[0].evidence[0].quote, quote);
    assert.equal(runs.filter((run) => run.symbol === "AMD" && run.status === "failed" && !run.applied).length, 2);
    assert.equal(budgets.filter((entry) => entry.action === "reserve").length, 6);
  } finally { await new Promise((resolve) => server.close(resolve)); }
}
