import { beforeEach, expect, it, vi } from "vitest";

const { cacheRows, query, listIdeas, symbolReviewDates, fundamentalsHistory, buildJudgeInput } = vi.hoisted(() => ({
  cacheRows: new Map<string, unknown>(),
  query: vi.fn(),
  listIdeas: vi.fn(),
  symbolReviewDates: vi.fn(),
  fundamentalsHistory: vi.fn(),
  buildJudgeInput: vi.fn(),
}));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: unknown[]) => Promise<unknown>, key: string[]) => async (...args: unknown[]) => {
    const cacheKey = JSON.stringify([key, args]);
    if (!cacheRows.has(cacheKey)) cacheRows.set(cacheKey, await fn(...args));
    return cacheRows.get(cacheKey);
  },
}));

vi.mock("../db/pool", () => ({ getPool: () => ({ query }) }));
vi.mock("../db/ideas", () => ({ listIdeas }));
vi.mock("../db/extraction-runs", () => ({ symbolReviewDates }));
vi.mock("../db/history", () => ({ fundamentalsHistory }));
vi.mock("../db/judge-input", () => ({ buildJudgeInput }));
vi.mock("./eodhd-private-use", () => ({ eodhdPrivateUse: () => false }));

import { companyIdea, companyReview, latestIdeas } from "./ideas-store";
import { SCORE_RULES_VERSION } from "../engine/score";
import { SIGNAL_RULES } from "../engine/signals";
import { latestShareCounts, storedInterestFacts, storedShareCounts } from "./flag-facts";

beforeEach(() => {
  cacheRows.clear();
  query.mockReset();
  listIdeas.mockReset();
  symbolReviewDates.mockReset();
  fundamentalsHistory.mockReset();
  buildJudgeInput.mockReset();
  buildJudgeInput.mockResolvedValue({ signals: [{ symbol: "AAPL", action: "WATCH", reasons: [] }, { symbol: "AMD", action: "ADD", reasons: ["Drawdown entry: 252-session drop"] }] });
  delete process.env.DATA_MODE;
  process.env.DATABASE_URL = "postgres://test";
});

it("keys company ideas and review dates by normalized ticker", async () => {
  listIdeas.mockResolvedValue([{ symbol: "AAPL", action: "WATCH", asOf: "2026-12-01", ruleConfigVersion: SIGNAL_RULES.version }, { symbol: "MSFT", action: "HOLD" }]);
  query.mockResolvedValue({ rows: [{ as_of: "2026-12-01", rules_version: SCORE_RULES_VERSION }] });
  symbolReviewDates.mockImplementation(async (_db, ticker: string) => ({ lastReviewed: ticker, nextDue: ticker }));
  expect((await companyIdea("aapl"))?.idea.symbol).toBe("AAPL");
  expect(await companyIdea("MSFT")).toBeNull();
  expect((await companyIdea("AAPL"))?.idea.symbol).toBe("AAPL");
  expect(await companyReview("aapl")).toEqual({ lastReviewed: "AAPL", nextDue: "AAPL" });
  expect(await companyReview("MSFT")).toEqual({ lastReviewed: "MSFT", nextDue: "MSFT" });
  await companyReview("AAPL");
  expect(symbolReviewDates).toHaveBeenCalledTimes(2);
  expect([...cacheRows.keys()].filter((key) => key.includes("company-idea"))).toHaveLength(2);
});

it("keeps an older buy while the current signal is still buy class and hides stale buys", async () => {
  listIdeas.mockResolvedValue([{ symbol: "AMD", action: "ADD", asOf: "2026-11-12", ruleConfigVersion: SIGNAL_RULES.version }]);
  query.mockResolvedValueOnce({ rows: [{ as_of: "2026-12-01", rules_version: SCORE_RULES_VERSION }] });
  expect((await companyIdea("AMD"))?.drawdownEntry).toBe(true);
  expect(buildJudgeInput).toHaveBeenCalledTimes(1);
  expect((await companyIdea("AMD"))?.idea.action).toBe("ADD");
  expect(buildJudgeInput).toHaveBeenCalledTimes(1);
  cacheRows.clear();
  buildJudgeInput.mockResolvedValue({ signals: [{ symbol: "AMD", action: "WATCH", reasons: [] }] });
  query.mockResolvedValueOnce({ rows: [{ as_of: "2026-12-01", rules_version: SCORE_RULES_VERSION }] });
  expect(await companyIdea("AMD")).toBeNull();
  cacheRows.clear();
  listIdeas.mockResolvedValue([{ symbol: "AMD", action: "ADD", asOf: "2026-12-01", ruleConfigVersion: SIGNAL_RULES.version }]);
  query.mockResolvedValueOnce({ rows: [{ as_of: "2026-12-01", rules_version: "old" }] });
  expect(await companyIdea("AMD")).toBeNull();
  cacheRows.clear();
  buildJudgeInput.mockResolvedValue({ signals: [{ symbol: "AMD", action: "HIGH_CONVICTION_ADD", reasons: [] }] });
  query.mockResolvedValueOnce({ rows: [{ as_of: "2026-12-01", rules_version: SCORE_RULES_VERSION }] });
  expect((await companyIdea("AMD"))?.idea.action).toBe("ADD");
});

it("filters the ideas list against current signals and shares score-date cached checks with company cards", async () => {
  listIdeas.mockResolvedValue([
    { symbol: "AMD", action: "ADD", asOf: "2026-11-12", ruleConfigVersion: SIGNAL_RULES.version },
    { symbol: "AAPL", action: "ADD", asOf: "2026-11-12", ruleConfigVersion: SIGNAL_RULES.version },
    { symbol: "MSFT", action: "WATCH", asOf: "2026-11-12", ruleConfigVersion: SIGNAL_RULES.version },
    { symbol: "OLD", action: "ADD", ruleConfigVersion: "old" },
  ]);
  query.mockResolvedValue({ rows: [{ as_of: "2026-12-01", rules_version: SCORE_RULES_VERSION }] });
  buildJudgeInput.mockResolvedValue({ signals: [
    { symbol: "AMD", action: "HIGH_CONVICTION_ADD", reasons: ["Drawdown entry: 252-session drop"] },
    { symbol: "AAPL", action: "WATCH", reasons: [] },
    { symbol: "MSFT", action: "WATCH", reasons: [] },
  ] });
  expect((await latestIdeas()).rows.map((row) => row.symbol)).toEqual(["AMD", "MSFT"]);
  expect(buildJudgeInput).toHaveBeenCalledTimes(3);
  expect((await companyIdea("AMD"))?.drawdownEntry).toBe(true);
  await latestIdeas();
  expect(buildJudgeInput).toHaveBeenCalledTimes(3);
  expect([...cacheRows.keys()].filter((key) => key.includes("current-idea-signal"))).toHaveLength(3);
  expect([...cacheRows.keys()].some((key) => key.includes("current-idea-signal") && key.includes("2026-12-01"))).toBe(true);
  cacheRows.clear();
  query.mockResolvedValue({ rows: [{ as_of: "2026-12-02", rules_version: SCORE_RULES_VERSION }] });
  buildJudgeInput.mockResolvedValue({ signals: [{ symbol: "AMD", action: "WATCH", reasons: [] }] });
  expect((await latestIdeas()).rows).toEqual([]);
  expect(await companyIdea("AMD")).toBeNull();
  expect([...cacheRows.keys()].some((key) => key.includes("current-idea-signal") && key.includes("2026-12-02"))).toBe(true);
});

it("hides ideas without a current score or signal and isolates failed checks", async () => {
  listIdeas.mockResolvedValue([
    { symbol: "AMD", action: "ADD", ruleConfigVersion: SIGNAL_RULES.version },
    { symbol: "AAPL", action: "WATCH", ruleConfigVersion: SIGNAL_RULES.version },
    { symbol: "MSFT", action: "ADD", ruleConfigVersion: SIGNAL_RULES.version },
  ]);
  query.mockImplementation(async (_sql, [symbol]) => {
    if (symbol === "AMD") throw new Error("unavailable");
    return { rows: symbol === "MSFT" ? [] : [{ as_of: "2026-12-01", rules_version: SCORE_RULES_VERSION }] };
  });
  expect((await latestIdeas()).rows.map((row) => row.symbol)).toEqual(["AAPL"]);
});

it("keeps interest and share facts separate per ticker", async () => {
  fundamentalsHistory.mockImplementation(async (_db, ticker: string, concept: string) => ({ rows: concept === "EntityCommonStockSharesOutstanding" ? [{ periodEnd: ticker, value: ticker === "AAPL" ? 100 : 200 }] : [] }));
  expect(await storedShareCounts("aapl")).toEqual([{ periodEnd: "AAPL", value: 100 }]);
  expect(await storedShareCounts("MSFT")).toEqual([{ periodEnd: "MSFT", value: 200 }]);
  await storedShareCounts("AAPL");
  expect(fundamentalsHistory.mock.calls.filter((call) => call[2] === "EntityCommonStockSharesOutstanding")).toHaveLength(2);
  await storedInterestFacts("AAPL");
  await storedInterestFacts("MSFT");
  await storedInterestFacts("aapl");
  expect([...cacheRows.keys()].filter((key) => key.includes("stored-interest-facts"))).toHaveLength(2);
});

it("uses one scanner share query for the same ticker set in any order", async () => {
  query.mockImplementation(async (_sql, [tickers]: [string[]]) => ({ rows: tickers.map((ticker) => ({ ticker, value: ticker === "AAPL" ? 100 : 200 })) }));
  expect(await latestShareCounts(["MSFT", "AAPL"])).toEqual({ AAPL: 100, MSFT: 200 });
  expect(await latestShareCounts(["aapl", "MSFT", "AAPL"])).toEqual({ AAPL: 100, MSFT: 200 });
  expect(query).toHaveBeenCalledTimes(1);
  expect(query.mock.calls[0][1][0]).toEqual(["AAPL", "MSFT"]);
});
