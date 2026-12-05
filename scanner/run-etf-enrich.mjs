#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getToken } from "./run-scan.mjs";
import { schemaErrors } from "./research-validate.mjs";
import { enrichEodhd, vendorSymbol } from "./eodhd-etf-enrich.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const schemaPath = join(here, "schema", "etf-enrich.schema.json");
export const chunks = (items, size = 20) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
export function parseArgs(argv, env = process.env) {
  const opts = { limit: 20, dryRun: false, baseUrl: env.INGEST_BASE_URL || "http://web.invest.svc.cluster.local:3000", timeoutS: 1200, outDir: env.RESEARCH_OUT_DIR || join(here, "out") };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dry-run") opts.dryRun = true;
    else if (["--limit", "--base-url", "--timeout-s", "--out-dir"].includes(argv[i])) { const key = { "--limit": "limit", "--base-url": "baseUrl", "--timeout-s": "timeoutS", "--out-dir": "outDir" }[argv[i]]; if (++i === argv.length) throw new Error(`Missing value for ${argv[i-1]}`); opts[key] = ["limit", "timeoutS"].includes(key) ? Number(argv[i]) : argv[i]; }
    else throw new Error(`Unknown argument ${argv[i]}`);
  }
  if (!Number.isInteger(opts.limit) || opts.limit < 1 || opts.limit > 10000) throw new Error("--limit must be 1 to 10000");
  if (!Number.isInteger(opts.timeoutS) || opts.timeoutS < 30 || opts.timeoutS > 3600) throw new Error("--timeout-s must be 30 to 3600");
  return opts;
}
export function validateBatch(output, input) {
  const errors = schemaErrors(output, JSON.parse(readFileSync(schemaPath, "utf8")));
  if (errors.length) return errors;
  const expected = new Set(input.map((item) => item.listingKey)); const seen = new Set();
  for (const item of output.items) { if (!expected.has(item.listingKey)) errors.push(`unexpected listing ${item.listingKey}`); if (seen.has(item.listingKey)) errors.push(`duplicate listing ${item.listingKey}`); seen.add(item.listingKey); }
  for (const key of expected) if (!seen.has(key)) errors.push(`missing listing ${key}`);
  return errors;
}
/** Indexed holdings cap in src/db/etf-detail.ts; the raw payload retains all rows. */
export const DETAIL_HOLDINGS = 2000;
/** Preserve the paid response. The detail store separately caps its indexed holdings rows. */
export function detailPayload(data) {
  const etf = data?.ETF_Data;
  if (!etf || typeof etf !== "object") return null;
  return data;
}
export async function postDetails(batch, cache, { base, token, request = fetch }) {
  let posted = 0;
  for (const row of batch) {
    const symbol = vendorSymbol(row); const data = detailPayload(symbol ? cache.get(symbol) : null);
    if (!symbol || !data) continue;
    const response = await request(`${base}/api/ingest/etf-detail`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ listingKey: row.listingKey, vendorSymbol: symbol, data }), signal: AbortSignal.timeout(60_000) });
    if (response.ok) posted++; else throw new Error(`etf-enrich ${row.listingKey}: detail ingest HTTP ${response.status}`);
  }
  return posted;
}
const REPORT_BACKOFF_MS = [1_000, 5_000];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export async function execute(opts, { env = process.env, request = fetch, log = console.log, sleep = wait } = {}) {
  if (env.RESEARCH_ENABLED === "off") { log("etf-enrich: skipped by RESEARCH_ENABLED=off"); return { batches: 0, failed: 0 }; }
  const maxCalls = Number(env.ETF_EODHD_DAILY_CALL_BUDGET ?? env.ETF_EODHD_MAX_CALLS ?? 15_000);
  if (!Number.isInteger(maxCalls) || maxCalls < 10 || maxCalls > 90_000 || maxCalls % 10 !== 0) throw new Error("ETF_EODHD_DAILY_CALL_BUDGET (or legacy ETF_EODHD_MAX_CALLS) must be a multiple of 10 from 10 to 90000");
  const token = env.INGEST_TOKEN || getToken(); if (!token) throw new Error("INGEST_TOKEN is required");
  if (!opts.dryRun && !env.EODHD_API_KEY) throw new Error("EODHD_API_KEY is required");
  const base = opts.baseUrl.replace(/\/$/, "");
  const headers = { Authorization: `Bearer ${token}` };
  const callsUrl = `${base}/api/ingest/etf-catalog/calls`;
  let callBudget = maxCalls; let enrichCallsToday = 0;
  if (!opts.dryRun) {
    const budgetResponse = await request(callsUrl, { headers, signal: AbortSignal.timeout(60_000) });
    if (!budgetResponse.ok) throw new Error(`ETF account budget HTTP ${budgetResponse.status}`);
    const budget = await budgetResponse.json();
    if (![budget.accountCallsToday, budget.enrichCallsToday, budget.accountBudget].every((n) => Number.isInteger(n) && n >= 0) || budget.accountBudget < 1)
      throw new Error("Invalid ETF account budget response");
    // Each fundamentals request costs 10 calls, so round down to stay inside the account cap.
    callBudget = Math.max(0, Math.floor(Math.min(maxCalls, budget.accountBudget - budget.accountCallsToday) / 10) * 10);
    enrichCallsToday = budget.enrichCallsToday;
  }
  const response = await request(`${base}/api/ingest/etf-catalog/pending?limit=${opts.limit}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`ETF pending HTTP ${response.status}`);
  const { items } = await response.json(); if (!Array.isArray(items)) throw new Error("ETF pending response has no items array");
  const selected = []; const symbols = new Set();
  for (const row of items) {
    const symbol = vendorSymbol(row);
    if (symbol && !symbols.has(symbol) && symbols.size * 10 >= callBudget) break;
    selected.push(row);
    if (symbol) symbols.add(symbol);
  }
  if (selected.length < items.length) log(`etf-enrich eodhd: stopped at ${callBudget}-call cap; ${items.length - selected.length} rows deferred`);
  let failed = 0; let vendorRequests = 0; const batches = chunks(selected); const cache = new Map();
  const meteredRequest = (url, init) => { vendorRequests++; return request(url, init); };
  const reportCalls = async () => {
    const totalCalls = enrichCallsToday + vendorRequests * 10;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const posted = await request(callsUrl, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ totalCalls }), signal: AbortSignal.timeout(60_000) });
        if (posted.ok) return;
        throw new Error(`ETF call report HTTP ${posted.status}`);
      } catch (error) { if (attempt === 2) throw error; await sleep(REPORT_BACKOFF_MS[attempt]); }
    }
  };
  mkdirSync(opts.outDir, { recursive: true });
  for (const [index, batch] of batches.entries()) {
    try {
      const result = await enrichEodhd(batch, { apiKey: env.EODHD_API_KEY, request: meteredRequest, dryRun: opts.dryRun, log, cache });
      if (opts.dryRun) continue;
      failed += batch.length - result.items.length;
      if (!result.items.length) continue;
      const output = { items: result.items };
      const completed = batch.filter((row) => !result.failedSymbols.includes(vendorSymbol(row) ?? row.listingKey));
      const errors = validateBatch(output, completed);
      if (errors.length) throw new Error(errors.join("; "));
      const file = join(opts.outDir, `etf-enrich-${Date.now()}-${index}.json`); writeFileSync(file, `${JSON.stringify(output, null, 2)}\n`);
      if (!opts.dryRun) { const posted = await request(`${base}/api/ingest/etf-catalog`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(output), signal: AbortSignal.timeout(120_000) }); if (!posted.ok) throw new Error(`ETF enrichment ingest HTTP ${posted.status}`); }
      const details = await postDetails(completed, cache, { base, token, request, log });
      log(`etf-enrich batch ${index+1}/${batches.length}: ${batch.length} rows, ${details} detail payloads${opts.dryRun ? " (dry run)" : ""}`);
    } catch (error) { throw new Error(`etf-enrich batch ${index+1}/${batches.length}: ${error.message}`); }
    finally { if (!opts.dryRun && vendorRequests) await reportCalls(); }
  }
  const fetchable = selected.filter((row) => vendorSymbol(row)).length;
  if (fetchable && failed === fetchable) throw new Error("all ETF symbols failed");
  return { batches: batches.length, failed, calls: vendorRequests * 10, budget: callBudget, estimatedCalls: symbols.size * 10, deferred: items.length - selected.length };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) execute(parseArgs(process.argv.slice(2))).then((result) => { console.log(JSON.stringify({ job: "etf-enrich", ...result })); }).catch((error) => { console.error(error.message); process.exitCode = 1; });
