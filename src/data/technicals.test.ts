import { describe, expect, it } from "vitest";
import { atrPercent, computeTechnicals, regimeOf, ret, rsi, type Bar } from "./technicals";

const bars = (closes: number[], volume = 1000): Bar[] => closes.map((c, i) => ({ date: new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: c, high: c * 1.01, low: c * 0.99, close: c, volume }));
const up = (n: number, step = 0.5, start = 50) => Array.from({ length: n }, (_, i) => start + i * step);

describe("technicals", () => {
  it("returns null under 200 bars", () => expect(computeTechnicals(bars(up(199)))).toBeNull());
  it("computes returns, averages and ranges on a straight line", () => {
    const t = computeTechnicals(bars(up(260)))!;
    expect(t.close).toBe(179.5);
    expect(t.return1dPercent).toBe(0.28);
    expect(t.return20dPercent).toBe(5.9);
    expect(t.vsMa20Percent).toBeGreaterThan(0);
    expect(t.vsMa200Percent).toBeGreaterThan(t.vsMa50Percent!);
    expect(t.rsi14).toBe(100);
    expect(t.regime).toBe("uptrend");
    expect(t.volumeRatio).toBe(1);
    expect(t.avgVolume20).toBe(1000);
    expect(t.rangePosition52w).toBeGreaterThan(95);
    expect(t.atrPercent14).toBeGreaterThan(0);
    expect(t.relativeStrength20).toBeNull();
  });
  it("relative strength is the stock return minus SPY over the same sessions", () => {
    const stock = bars(up(260, 0.5));
    const spy = bars(up(260, 0.1, 400));
    const t = computeTechnicals(stock, spy)!;
    expect(t.relativeStrength20).toBe(Number((ret(stock.map((b) => b.close), 20)! - ret(spy.map((b) => b.close), 20)!).toFixed(2)));
    expect(t.relativeStrength60).toBeGreaterThan(0);
  });
  it("uses the sector median for each complete window and SPY otherwise", () => {
    const stock = bars(Array(260).fill(100));
    stock[259] = { ...stock[259], close: 80, open: 80, high: 100, low: 79 };
    const peer = bars(Array(260).fill(100));
    peer[259] = { ...peer[259], close: 90, open: 90, high: 100, low: 89 };
    const spy = bars(Array(260).fill(100));
    spy[259] = { ...spy[259], close: 85, open: 85, high: 100, low: 84 };
    const sector = computeTechnicals(stock, spy, [peer])!;
    expect(sector.benchmarkKind52w).toBe("sector");
    expect(sector.benchmarkDrawdown52wPercent).toBeCloseTo(10.89);
    const secondPeer = bars(Array(260).fill(100));
    secondPeer[259] = { ...secondPeer[259], close: 80, open: 80, high: 100, low: 79 };
    expect(computeTechnicals(stock, spy, [peer, secondPeer])?.benchmarkDrawdown52wPercent).toBeCloseTo((10.89 + 20.79) / 2);
    const fallback = computeTechnicals(stock, spy, [])!;
    expect(fallback.benchmarkKind52w).toBe("SPY");
    expect(fallback.benchmarkDrawdown52wPercent).toBeCloseTo(15.84);
    const shortPeer = computeTechnicals(stock, spy, [peer.slice(-63)])!;
    expect(shortPeer.benchmarkKind52w).toBe("SPY");
    expect(shortPeer.benchmarkKind63d).toBe("sector");
    expect(computeTechnicals(stock.slice(0, 251), spy.slice(0, 251))?.belowHigh52wPercent).toBeNull();
    expect(computeTechnicals(stock, spy)?.belowHigh52wPercent).not.toBeNull();
  });
  it("needs a strict higher low to stabilise", () => {
    const flat = bars(Array(260).fill(100));
    expect(computeTechnicals(flat)?.stabilisedHigherLow).toBe(false);
    const rising = flat.map((bar, index) => index >= 255 ? { ...bar, low: 99.1 } : bar);
    expect(computeTechnicals(rising)?.stabilisedHigherLow).toBe(true);
  });
  it("labels a 7 percent dip in an uptrend as pullback and a break under the MA200 as downtrend", () => {
    const dip = [...up(250), ...[0.99, 0.97, 0.95, 0.94, 0.93, 0.92, 0.925, 0.93, 0.93, 0.93].map((k) => k * 175)];
    expect(computeTechnicals(bars(dip))!.regime).toBe("pullback");
    const down = Array.from({ length: 260 }, (_, i) => 200 - i * 0.4);
    expect(computeTechnicals(bars(down))!.regime).toBe("downtrend");
    expect(regimeOf(100, 90, 80, 12)).toBe("deep_pullback");
    expect(regimeOf(100, null, null, 0)).toBe("range");
    expect(regimeOf(110, 90, 100, 0)).toBe("range");
  });
  it("RSI is 50 on a flat series, 0 on a straight fall and ATR is a percent of the close", () => {
    expect(rsi(Array(30).fill(10))).toBe(50);
    expect(rsi(Array.from({ length: 30 }, (_, i) => 100 - i))).toBe(0);
    expect(atrPercent(bars(Array(30).fill(100)))).toBe(2);
  });
  it("is deterministic and leaves the input alone", () => {
    const input = bars(up(260));
    const copy = JSON.stringify(input);
    expect(computeTechnicals(input)).toEqual(computeTechnicals(JSON.parse(copy)));
    expect(JSON.stringify(input)).toBe(copy);
  });
});
