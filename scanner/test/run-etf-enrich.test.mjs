import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DETAIL_HOLDINGS, chunks, detailPayload, execute, parseArgs, postDetails, validateBatch } from "../run-etf-enrich.mjs";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/eodhd-etf.json", import.meta.url)));
const first = { listingKey: "NYSEARCA:SPY", isin: null, symbol: "SPY", exchange: "NYSEARCA", name: "SPDR ETF" };
const enriched = { listingKey: first.listingKey, isin: "US78462F1030", issuer: "State Street", assetClass: "equity", region: "US", theme: null, trackedIndex: "S&P 500", terPct: 0.09, aumUsdM: 600000, domicile: "US", replication: "physical", distribution: "dist", ucits: false, ucitsHint: null, terGap: null, sourceUrl: "https://example.com/spy" };

test("enrichment schema requires every listing and an HTTPS source", () => {
  assert.deepEqual(validateBatch({ items: [enriched] }, [first]), []);
  assert.match(validateBatch({ items: [] }, [first]).join(" "), /items|missing/);
  assert.match(validateBatch({ items: [{ ...enriched, sourceUrl: "http://example.com" }] }, [first]).join(" "), /sourceUrl/);
  assert.deepEqual(chunks(Array.from({ length: 41 }, (_, i) => i)).map((batch) => batch.length), [20,20,1]);
});

test("a failed ETF symbol is skipped while the batch posts the others", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "etf-enrich-test-")); let vendorCalls = 0; const posts = []; const reports = [];
  const items = Array.from({ length: 21 }, (_, i) => ({ ...first, listingKey: `NYSEARCA:E${i}`, symbol: `E${i}` }));
  const request = async (url, init = {}) => {
    if (String(url).endsWith("/calls")) {
      if (init.method === "POST") { reports.push(JSON.parse(init.body).totalCalls); return { ok: true }; }
      return { ok: true, json: async () => ({ accountCallsToday: 0, enrichCallsToday: 0, accountBudget: 70000 }) };
    }
    if (init.method === "POST") { (String(url).endsWith("/etf-detail") ? details : posts).push(JSON.parse(init.body)); return { ok: true }; }
    if (String(url).includes("/pending?")) return { ok: true, json: async () => ({ items }) };
    return ++vendorCalls === 1 ? { ok: false, status: 500 } : { ok: true, json: async () => fixture };
  };
  const details = [];
  try {
    const result = await execute(parseArgs(["--limit", "21", "--out-dir", outDir]), { env: { INGEST_TOKEN: "test", EODHD_API_KEY: "test" }, request, log: () => {} });
    assert.deepEqual(result, { batches: 2, failed: 1, calls: 210, budget: 15000, estimatedCalls: 210, deferred: 0 });
    assert.equal(posts.length, 2);
    assert.equal(posts[0].items.length, 19);
    assert.equal(posts[1].items[0].listingKey, "NYSEARCA:E20");
    assert.equal(details.length, 20);
    assert.deepEqual(Object.keys(details[0]), ["listingKey", "vendorSymbol", "data"]);
    assert.equal(details[0].vendorSymbol, "E1.US");
    assert.deepEqual(reports, [200, 210]);
  } finally { rmSync(outDir, { recursive: true, force: true }); }
});

test("a batch with only unmapped listings posts incomplete rows without failing", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "etf-enrich-unmapped-"));
  const items = ["IE000J5KZO06", "IE000N4P5QK5"].map((isin) => ({ listingKey: isin, isin, symbol: null, exchange: "XETR" }));
  const posts = []; const logs = [];
  const request = async (url, init = {}) => {
    if (String(url).endsWith("/calls")) return { ok: true, json: async () => ({ accountCallsToday: 0, enrichCallsToday: 0, accountBudget: 70000 }) };
    if (String(url).includes("/pending?")) return { ok: true, json: async () => ({ items }) };
    if (String(url).endsWith("/etf-catalog") && init.method === "POST") { posts.push(JSON.parse(init.body)); return { ok: true }; }
    throw new Error(`unexpected request ${url}`);
  };
  try {
    const result = await execute(parseArgs(["--out-dir", outDir]), { env: { INGEST_TOKEN: "test", EODHD_API_KEY: "test" }, request, log: (message) => logs.push(message) });
    assert.deepEqual(result, { batches: 1, failed: 0, calls: 0, budget: 15000, estimatedCalls: 0, deferred: 0 });
    assert.deepEqual(posts[0].items.map((item) => [item.listingKey, item.sourceUrl, item.issuer]), items.map((item) => [item.listingKey, null, null]));
    assert.equal(posts.length, 1);
    for (const item of items) assert.ok(logs.includes(`etf-enrich ${item.listingKey}: no EODHD vendor symbol; marked incomplete`));
  } finally { rmSync(outDir, { recursive: true, force: true }); }
});

test("a mixed batch posts unmapped and fetched rows while counting fetch failures", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "etf-enrich-mixed-"));
  const unmapped = { listingKey: "IE000J5KZO06", isin: "IE000J5KZO06", symbol: null, exchange: "XETR" };
  const failed = { ...first, listingKey: "NYSEARCA:BAD", symbol: "BAD" };
  const items = [unmapped, failed, first];
  const posts = []; const details = []; const vendorCalls = []; const logs = [];
  const request = async (url, init = {}) => {
    if (String(url).endsWith("/calls")) return init.method === "POST" ? { ok: true } : { ok: true, json: async () => ({ accountCallsToday: 0, enrichCallsToday: 0, accountBudget: 70000 }) };
    if (String(url).includes("/pending?")) return { ok: true, json: async () => ({ items }) };
    if (String(url).endsWith("/etf-catalog") && init.method === "POST") { posts.push(JSON.parse(init.body)); return { ok: true }; }
    if (String(url).endsWith("/etf-detail") && init.method === "POST") { details.push(JSON.parse(init.body)); return { ok: true }; }
    vendorCalls.push(String(url));
    return String(url).includes("BAD.US") ? { ok: false, status: 500 } : { ok: true, json: async () => fixture };
  };
  try {
    const result = await execute(parseArgs(["--out-dir", outDir]), { env: { INGEST_TOKEN: "test", EODHD_API_KEY: "test" }, request, log: (message) => logs.push(message) });
    assert.deepEqual(result, { batches: 1, failed: 1, calls: 20, budget: 15000, estimatedCalls: 20, deferred: 0 });
    assert.deepEqual(posts[0].items.map((item) => item.listingKey), [unmapped.listingKey, first.listingKey]);
    assert.deepEqual(details.map((item) => item.listingKey), [first.listingKey]);
    assert.equal(vendorCalls.length, 2);
    assert.ok(logs.some((message) => message.includes("BAD.US: EODHD fundamentals BAD.US: HTTP 500")));
  } finally { rmSync(outDir, { recursive: true, force: true }); }
});

test("a mixed batch fails when every vendor fetch fails", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "etf-enrich-mixed-failed-"));
  const unmapped = { listingKey: "IE000J5KZO06", isin: "IE000J5KZO06", symbol: null, exchange: "XETR" };
  const items = [unmapped, first, { ...first, listingKey: "NYSEARCA:BAD", symbol: "BAD" }];
  const posts = []; const vendorCalls = []; const reports = [];
  const request = async (url, init = {}) => {
    if (String(url).endsWith("/calls")) {
      if (init.method === "POST") { reports.push(JSON.parse(init.body).totalCalls); return { ok: true }; }
      return { ok: true, json: async () => ({ accountCallsToday: 0, enrichCallsToday: 0, accountBudget: 70000 }) };
    }
    if (String(url).includes("/pending?")) return { ok: true, json: async () => ({ items }) };
    if (String(url).endsWith("/etf-catalog") && init.method === "POST") { posts.push(JSON.parse(init.body)); return { ok: true }; }
    vendorCalls.push(String(url));
    return { ok: false, status: 500 };
  };
  try {
    await assert.rejects(execute(parseArgs(["--out-dir", outDir]), { env: { INGEST_TOKEN: "test", EODHD_API_KEY: "test" }, request, log: () => {} }), /all ETF symbols failed/);
    assert.deepEqual(posts[0].items.map((item) => item.listingKey), [unmapped.listingKey]);
    assert.equal(vendorCalls.length, 2);
    assert.deepEqual(reports, [20]);
  } finally { rmSync(outDir, { recursive: true, force: true }); }
});

test("a batch with only fetch failures still fails", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "etf-enrich-failed-")); const posts = [];
  const request = async (url, init = {}) => {
    if (String(url).endsWith("/calls")) return init.method === "POST" ? { ok: true } : { ok: true, json: async () => ({ accountCallsToday: 0, enrichCallsToday: 0, accountBudget: 70000 }) };
    if (String(url).includes("/pending?")) return { ok: true, json: async () => ({ items: [first] }) };
    if (init.method === "POST") { posts.push(JSON.parse(init.body)); return { ok: true }; }
    return { ok: false, status: 500 };
  };
  try {
    await assert.rejects(execute(parseArgs(["--out-dir", outDir]), { env: { INGEST_TOKEN: "test", EODHD_API_KEY: "test" }, request, log: () => {} }), /all ETF symbols failed/);
    assert.deepEqual(posts, []);
  } finally { rmSync(outDir, { recursive: true, force: true }); }
});

test("a missing EODHD key fails the batch without an ingest write", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "etf-enrich-test-")); const posts = [];
  const request = async (url, init = {}) => String(url).endsWith("/calls")
    ? { ok: true, json: async () => ({ accountCallsToday: 0, enrichCallsToday: 0, accountBudget: 70000 }) }
    : init.method === "POST" ? (posts.push(init.body), { ok: true }) : { ok: true, json: async () => ({ items: [first] }) };
  try {
    await assert.rejects(execute(parseArgs(["--out-dir", outDir]), { env: { INGEST_TOKEN: "test" }, request, log: () => {} }), /EODHD_API_KEY/);
    assert.equal(posts.length, 0);
  } finally { rmSync(outDir, { recursive: true, force: true }); }
});

test("detail payload keeps the complete paid response", () => {
  const holdings = Object.fromEntries(Array.from({ length: DETAIL_HOLDINGS + 3 }, (_, i) => [`H${i}.US`, { "Assets_%": i }]));
  const payload = detailPayload({ General: { Type: "ETF", ISIN: "US78462F1030", CurrencyCode: "USD", Description: "long" }, Technicals: { "52WeekHigh": 100 }, ETF_Data: { Holdings: holdings, Yield: 1 } });
  assert.equal(payload.General.Description, "long");
  assert.equal(payload.Technicals["52WeekHigh"], 100);
  assert.equal(Object.keys(payload.ETF_Data.Holdings).length, DETAIL_HOLDINGS + 3);
  assert.ok(payload.ETF_Data.Holdings[`H${DETAIL_HOLDINGS + 2}.US`]);
  assert.ok(payload.ETF_Data.Holdings["H0.US"]);
  assert.equal(detailPayload({ General: {} }), null);
});

test("one cached vendor response is stored for every matching listing", async () => {
  const rows = [first, { ...first, listingKey: "NYSE:SPY" }];
  const bodies = [];
  const count = await postDetails(rows, new Map([["SPY.US", fixture]]), {
    base: "http://localhost", token: "test", request: async (_url, options) => { bodies.push(JSON.parse(options.body)); return { ok: true }; }, log: () => {},
  });
  assert.equal(count, 2);
  assert.deepEqual(bodies.map((body) => body.listingKey), rows.map((row) => row.listingKey));
});

test("daily call budget stops at unique symbols and leaves remaining rows pending", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "etf-enrich-budget-")); const urls = [];
  const items = Array.from({ length: 5 }, (_, i) => ({ ...first, listingKey: `NYSEARCA:E${i}`, symbol: `E${i}` }));
  const request = async (url, init = {}) => {
    urls.push(String(url));
    if (String(url).endsWith("/calls")) return init.method === "POST" ? { ok: true } : { ok: true, json: async () => ({ accountCallsToday: 0, enrichCallsToday: 0, accountBudget: 70000 }) };
    if (String(url).includes("/pending?")) return { ok: true, json: async () => ({ items }) };
    if (init.method === "POST") return { ok: true };
    return { ok: true, json: async () => fixture };
  };
  try {
    const opts = parseArgs(["--limit", "5", "--out-dir", outDir]);
    const result = await execute(opts, { env: { INGEST_TOKEN: "test", EODHD_API_KEY: "test", ETF_EODHD_DAILY_CALL_BUDGET: "20" }, request, log: () => {} });
    assert.deepEqual(result, { batches: 1, failed: 0, calls: 20, budget: 20, estimatedCalls: 20, deferred: 3 });
    assert.equal(urls.filter((url) => url.includes("eodhd.com")).length, 2);
  } finally { rmSync(outDir, { recursive: true, force: true }); }
});

test("account budget limits enrich and an exhausted account sends no vendor requests", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "etf-enrich-account-"));
  const items = Array.from({ length: 3 }, (_, i) => ({ ...first, listingKey: `NYSEARCA:E${i}`, symbol: `E${i}` }));
  let remaining = 10; const vendorUrls = []; const reports = [];
  const request = async (url, init = {}) => {
    if (String(url).endsWith("/calls")) {
      if (init.method === "POST") { reports.push(JSON.parse(init.body).totalCalls); return { ok: true }; }
      return { ok: true, json: async () => ({ accountCallsToday: 70_000 - remaining, enrichCallsToday: 50, accountBudget: 70_000 }) };
    }
    if (String(url).includes("/pending?")) return { ok: true, json: async () => ({ items }) };
    if (init.method === "POST") return { ok: true };
    vendorUrls.push(String(url)); return { ok: true, json: async () => fixture };
  };
  try {
    const opts = parseArgs(["--limit", "3", "--out-dir", outDir]);
    const firstRun = await execute(opts, { env: { INGEST_TOKEN: "test", EODHD_API_KEY: "test" }, request, log: () => {} });
    assert.deepEqual(firstRun, { batches: 1, failed: 0, calls: 10, budget: 10, estimatedCalls: 10, deferred: 2 });
    assert.deepEqual(reports, [60]);
    remaining = 0;
    const secondRun = await execute(opts, { env: { INGEST_TOKEN: "test", EODHD_API_KEY: "test" }, request, log: () => {} });
    assert.deepEqual(secondRun, { batches: 0, failed: 0, calls: 0, budget: 0, estimatedCalls: 0, deferred: 3 });
    assert.equal(vendorUrls.length, 1);
    assert.deepEqual(reports, [60]);
    // 9 calls left is less than one fundamentals request, so nothing is sent.
    remaining = 9;
    const thirdRun = await execute(opts, { env: { INGEST_TOKEN: "test", EODHD_API_KEY: "test" }, request, log: () => {} });
    assert.deepEqual(thirdRun, { batches: 0, failed: 0, calls: 0, budget: 0, estimatedCalls: 0, deferred: 3 });
    assert.equal(vendorUrls.length, 1);
  } finally { rmSync(outDir, { recursive: true, force: true }); }
});

test("call report retries with backoff and fails the run after three attempts", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "etf-enrich-report-")); const waits = []; let reportAttempts = 0;
  const request = async (url, init = {}) => {
    if (String(url).endsWith("/calls")) {
      if (init.method === "POST") { reportAttempts++; return { ok: false, status: 503 }; }
      return { ok: true, json: async () => ({ accountCallsToday: 0, enrichCallsToday: 0, accountBudget: 70000 }) };
    }
    if (String(url).includes("/pending?")) return { ok: true, json: async () => ({ items: [first] }) };
    if (init.method === "POST") return { ok: true };
    return { ok: true, json: async () => fixture };
  };
  try {
    await assert.rejects(
      execute(parseArgs(["--out-dir", outDir]), { env: { INGEST_TOKEN: "test", EODHD_API_KEY: "test" }, request, log: () => {}, sleep: async (ms) => { waits.push(ms); } }),
      /ETF call report HTTP 503/,
    );
    assert.equal(reportAttempts, 3);
    assert.deepEqual(waits, [1000, 5000]);
  } finally { rmSync(outDir, { recursive: true, force: true }); }
});
