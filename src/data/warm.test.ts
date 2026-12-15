import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ unstable_cache: () => async () => { throw new Error("Invariant: incrementalCache missing in unstable_cache"); }, revalidateTag: vi.fn() }));
const query = vi.fn();
vi.mock("../db/pool", () => ({ getPool: () => ({ query }) }));
import { clearWebCache } from "./web-cache";
import { instrumentUniverse, latestScores, latestScoreSummaries, warmWebCaches } from "./store";
import { ruleStreaks } from "../db/rules-streak";
import { publicHorizons } from "./public-horizons";
import { latestShareCounts } from "./flag-facts";
import { latestShortlist, latestModelPortfolio } from "./shortlist";
import { currentSignals } from "./held-signals";
import { purgeWebCache } from "./purge";

const runtime = process.env.NEXT_RUNTIME;
beforeEach(() => { process.env.NEXT_RUNTIME = "nodejs"; delete process.env.DATA_MODE; clearWebCache(); query.mockReset(); });
afterEach(() => { if (runtime === undefined) delete process.env.NEXT_RUNTIME; else process.env.NEXT_RUNTIME = runtime; });

it("fills the stocks and dashboard caches so the first visitors read memory", async () => {
  query.mockImplementation(async (sql: string) => {
    if (sql.includes("SELECT l.ticker")) return { rows: [{ ticker: "AMD", name: "AMD", sector: "Technology", tier: 1, source: "guide", list: "core", as_of: "2026-10-14", audit: { ticker: "AMD", asOf: "2026-10-14", state: "Watch", ruleHits: [], inputs: { bars: [] } } }] };
    return { rows: [] };
  });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  expect(await warmWebCaches()).toBe(true);
  const warmed = query.mock.calls.length;
  expect(warmed).toBeGreaterThanOrEqual(10);
  const shortlist = await latestShortlist();
  await Promise.all([latestScores(), latestScoreSummaries(), instrumentUniverse(), ruleStreaks(), publicHorizons(), latestShareCounts(["AMD"]),
    latestModelPortfolio("public"), latestModelPortfolio("owner"), shortlist, currentSignals("2026-10-14", ["AMD"], [])]);
  expect(query).toHaveBeenCalledTimes(warmed);
  expect(query.mock.calls.some(([sql, params]) => String(sql).includes("f.ticker = ANY") && JSON.stringify(params?.[0]) === '["AMD"]')).toBe(true);
  expect(log).toHaveBeenCalledWith(expect.stringContaining("\"failed\":0"));
  log.mockRestore();
});

it("keys the derived reads with the scores refreshed after a purge", async () => {
  const scoreRow = (ticker: string, asOf: string) => ({ ticker, name: ticker, sector: "Technology", tier: 1, source: "guide", list: "core", as_of: asOf, audit: { ticker, asOf, state: "Watch", ruleHits: [], inputs: { bars: [] } } });
  let rows = [scoreRow("AMD", "2026-10-14")];
  query.mockImplementation(async (sql: string) => (sql.includes("SELECT l.ticker") ? { rows } : { rows: [] }));
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  expect(await warmWebCaches()).toBe(true);
  rows = [scoreRow("AMD", "2026-10-15"), scoreRow("NVDA", "2026-10-15")];
  purgeWebCache(["scores", "portfolio"]);
  expect(await warmWebCaches()).toBe(true);
  const warmed = query.mock.calls.length;
  const scores = await latestScores();
  expect(scores.lastUpdated).toBe("2026-10-15");
  await Promise.all([currentSignals("2026-10-15", ["AMD", "NVDA"], []), latestShareCounts(["AMD", "NVDA"])]);
  expect(query).toHaveBeenCalledTimes(warmed);
  log.mockRestore();
});

it("does not throw when the database is down", async () => {
  query.mockRejectedValue(new Error("connect ECONNREFUSED"));
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  await expect(warmWebCaches()).resolves.toBe(false);
  expect(log).toHaveBeenCalledWith(expect.stringContaining("web_cache_warm"));
  log.mockRestore();
});

it("is skipped in fixture mode", async () => {
  process.env.DATA_MODE = "fixture";
  await warmWebCaches();
  expect(query).not.toHaveBeenCalled();
});
