import { expect, it, vi } from "vitest";

const { buildJudgeInput } = vi.hoisted(() => ({ buildJudgeInput: vi.fn() }));
vi.mock("../db/pool", () => ({ getPool: () => ({ query: vi.fn() }) }));
vi.mock("../db/judge-input", () => ({
  buildJudgeInput,
  signalInputFor: (symbol: { symbol: string; fields: Record<string, unknown>; score: { total: number; state: string }; technicals: unknown }) => ({ symbol: symbol.symbol, held: null, score: symbol.score, ruleHits: [], fields: symbol.fields, expiredFields: [], technicals: symbol.technicals }),
}));

import { currentHeldSignals } from "./held-signals";

const field = (value: boolean) => ({ value, agreement: "agree", verified: true, carriedFrom: null });

it("recomputes held signals from current facts and turns damage plus a large drop into thesis broken", async () => {
  buildJudgeInput.mockResolvedValue({ symbols: [{ symbol: "AMD", score: { total: 5, state: "Criteria broken" }, fields: { revenueDeclining: field(true), guidanceCut: field(false) }, technicals: { regime: "downtrend", belowHigh52wPercent: 20 } }] });
  const signals = await currentHeldSignals("2026-12-01", ["AMD", "AMD"]);
  expect(buildJudgeInput.mock.calls.at(-1)?.slice(1)).toEqual(["2026-12-01", expect.any(Date), 1, ["AMD"], true]);
  expect(signals.map((signal) => [signal.symbol, signal.action])).toEqual([["AMD", "THESIS_BROKEN"]]);
});
