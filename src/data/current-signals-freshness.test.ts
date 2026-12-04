import { afterEach, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("../db/pool", () => ({ getPool: () => ({ query }) }));

import { buildJudgeInput } from "../db/judge-input";
import { currentHeldSignals, currentSignals } from "./held-signals";

afterEach(() => {
  vi.unstubAllEnvs();
  query.mockReset();
});

it("evaluates accepted older audits at the requested date through judge and current page signals", async () => {
  vi.stubEnv("CARRY_FORWARD", "on");
  vi.stubEnv("DATA_MODE", "db");
  const auditDate = "2026-11-25";
  const requestedDate = "2026-12-03";
  const ruleHits = [["revenue-acceleration", 4], ["earnings", 3], ["catalyst", 2], ["accumulation", 1], ["above-ma", 3], ["uptrend", 3], ["green-volume", 2], ["dip", 2], ["rotation", 2], ["macro-data", 3]].map(([id, points]) => ({ id, points, matched: true }));
  const stored = { ticker: "X", name: "X", sector: "Technology", tier: 1, audit: { ticker: "X", asOf: auditDate, technical: 10, fundamentals: 10, macro: 5, total: 25, state: "Setup met (>=18)", invalidReasons: [], inputs: {}, ruleHits } };
  const saved = JSON.stringify(stored);
  const fact = (field: string, value: boolean | null, publishedAt = auditDate) => ({ symbol: "X", field, value, as_of: auditDate, agreement: "data_rule", verified: value !== null, reason: "stored evidence", carried_from: null, evidence_refs: [{ url: "https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json", publishedAt }] });
  const facts = [fact("revenueAccelerating", true), fact("revenueDeclining", false), fact("epsBeat", true, "2026-08-20"), fact("guidanceRaised", null), fact("guidanceCut", false), fact("productCatalyst", true), fact("insiderOrInstitutionalBuying", true), fact("dataTailwind", true, "2026-11-01"), fact("sectorRotationIntoGrowth", true, "2026-11-01")];
  const savedFacts = JSON.stringify(facts);
  const prices = Array.from({ length: 260 }, (_, index) => ({ ticker: "X", bar_date: new Date(Date.UTC(2026, 11, 3) - (259 - index) * 86400000).toISOString().slice(0, 10), open: String(100 + index * 0.15), high: String(101 + index * 0.15), low: String(99 + index * 0.15), close: String(100 + index * 0.15), volume: "1000" }));
  query.mockImplementation(async (sql: string, args: unknown[] = []) => ({ rows: sql.includes("FROM score_results") ? [stored] : sql.includes("FROM consensus_findings") ? facts : sql.includes("FROM daily_bars") ? prices.filter((price) => price.bar_date <= String(args[1])) : [] }));

  const historical = await buildJudgeInput({ query } as never, auditDate);
  expect(historical.symbols[0].expiredFields).toEqual([]);
  expect(historical.signals[0]).toMatchObject({ action: "HIGH_CONVICTION_ADD", scores: { data: { earned: 10, evidenced: 10 }, macro: { earned: 5, evidenced: 5 } } });

  const current = await buildJudgeInput({ query } as never, requestedDate);
  expect(current.asOf).toBe(requestedDate);
  expect(current.symbols[0].score.asOf).toBe(auditDate);
  expect(current.symbols[0].expiredFields).toEqual(["dataTailwind", "epsBeat", "sectorRotationIntoGrowth"]);
  for (const field of current.symbols[0].expiredFields) {
    expect(current.symbols[0].fields[field]).toMatchObject({ value: null, verified: false });
    expect(current.symbols[0].evidence.some((item) => item.field === field)).toBe(false);
  }
  const scores = { data: { earned: 7, evidenced: 7, coverage: 70, unknown: ["earnings"] }, macro: { earned: 0, evidenced: 0, coverage: 0, unknown: ["rotation", "macro-data"] } };
  expect(current.signals[0]).toMatchObject({ action: "WATCH", scores });
  expect(await currentSignals(requestedDate, ["X"])).toMatchObject([{ action: "WATCH", scores, asOf: auditDate }]);
  expect(await currentHeldSignals(requestedDate, ["X"])).toMatchObject([{ action: "HOLD", scores, asOf: auditDate }]);
  expect(JSON.stringify(stored)).toBe(saved);
  expect(JSON.stringify(facts)).toBe(savedFacts);
});
