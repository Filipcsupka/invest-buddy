import { expect, it } from "vitest";
import { score } from "../engine/score";
import type { Fundamentals, Macro } from "../engine";
import { computeTechnicals, type Bar } from "./technicals";
import { splitAdjustedBars } from "./split-adjust";

const fundamentals: Fundamentals = { revenueGrowthCurrent: 10, revenueGrowthPrior: 8, revenueAccelerating: true, revenueDeclining: false, epsBeat: true, guidanceRaised: true, earningsMissAndGuidanceCut: false, productCatalyst: true, insiderOrInstitutionalAccumulation: true, noRevenue: false, memePump: false };
const macro: Macro = { growthSectorRotation: true, dataTailwind: true };
const date = (index: number) => new Date(Date.UTC(2025, 0, 1 + index)).toISOString().slice(0, 10);
const baseline: Bar[] = Array.from({ length: 260 }, (_, index) => {
  const close = 80 + index * 0.1;
  return { date: date(index), open: close, high: close * 1.01, low: close * 0.99, close, volume: 1000 };
});

it("adjusts a 4:1 split before scoring and drawdown checks", () => {
  const splitDate = baseline[255].date;
  const raw = baseline.map((bar) => bar.date < splitDate ? { ...bar, open: bar.open * 4, high: bar.high * 4, low: bar.low * 4, close: bar.close * 4, volume: bar.volume / 4 } : bar);
  const adjusted = splitAdjustedBars(raw, [{ actionDate: splitDate, ratio: 4 }]);
  expect(computeTechnicals(raw)?.belowHigh52wPercent).toBeGreaterThan(70);
  expect(computeTechnicals(adjusted)?.belowHigh52wPercent).toEqual(computeTechnicals(baseline)?.belowHigh52wPercent);
  expect(computeTechnicals(adjusted)?.regime).toEqual(computeTechnicals(baseline)?.regime);
  expect(score({ ticker: "SPLIT", bars: adjusted, fundamentals, macro }).state).toEqual(score({ ticker: "SPLIT", bars: baseline, fundamentals, macro }).state);
  expect(adjusted[0].volume).toBe(1000);
  expect(raw[0].close).toBe(baseline[0].close * 4);
});

it("does not divide history already restated onto the post-split basis", () => {
  expect(splitAdjustedBars(baseline, [{ actionDate: baseline[255].date, ratio: 4 }])).toEqual(baseline);
});

it.each([1.5, 1.25, 0.1])("adjusts a %s ratio and leaves restated bars unchanged", (ratio) => {
  const actionDate = baseline[200].date;
  const raw = baseline.map((bar) => bar.date < actionDate ? { ...bar, open: bar.open * ratio, high: bar.high * ratio, low: bar.low * ratio, close: bar.close * ratio, volume: bar.volume / ratio } : bar);
  for (const [index, bar] of splitAdjustedBars(raw, [{ actionDate, ratio }]).entries()) expect(bar.close).toBeCloseTo(baseline[index].close, 8);
  expect(splitAdjustedBars(baseline, [{ actionDate, ratio }])).toEqual(baseline);
});

it("applies cumulative actions and an action dated on a non-trading day", () => {
  const first = baseline[100].date;
  const second = baseline[200].date;
  const trading = baseline.filter((bar) => bar.date !== second);
  const raw = trading.map((bar) => {
    const factor = (bar.date < first ? 2 : 1) * (bar.date < second ? 4 : 1);
    return { ...bar, open: bar.open * factor, high: bar.high * factor, low: bar.low * factor, close: bar.close * factor, volume: bar.volume / factor };
  });
  expect(splitAdjustedBars(raw, [{ actionDate: first, ratio: 2 }, { actionDate: second, ratio: 4 }]).map((bar) => bar.close)).toEqual(trading.map((bar) => bar.close));
});
