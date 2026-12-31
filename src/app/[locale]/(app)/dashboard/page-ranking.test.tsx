import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { scoredUniverse } from "@/data/scored";
import { SCORE_STRIP_LIMIT } from "@/components/score-strip";

const scores = vi.fn();
const portfolio = vi.fn();
const signals = vi.fn();
const changes = vi.fn();
const order = vi.hoisted(() => ({ events: [] as string[] }));
const presented = vi.hoisted(() => ({ count: 0 }));
vi.mock("@/data/store", () => ({
  latestScoreSummaries: () => scores(), latestScores: () => scores(), latestPortfolio: () => portfolio(), brokerSymbolsForOwner: async () => ({ W0003: "W3.DE" }), stale: () => false,
  portfolioIndexedSeries: async () => { order.events.push("indexed:start"); await new Promise((resolve) => setTimeout(resolve, 20)); order.events.push("indexed:end"); return { points: [], twrPercent: null, benchmarkPercent: null }; },
}));
vi.mock("@/viewer/get-viewer", () => ({ getViewer: async () => ({ tier: "admin", preview: false, owner: true, userId: "1" }) }));
vi.mock("@/data/state-changes", () => ({ latestStateChanges: () => changes() }));
vi.mock("@/data/etf-state-changes", () => ({ latestEtfBandChanges: async () => ({ asOf: null, comparable: false, changes: [] }) }));
vi.mock("@/data/macro-calendar-store", () => ({ storedMacroEvents: async () => [] }));
vi.mock("@/db/etf-catalog", async (importOriginal) => ({ ...await importOriginal<typeof import("@/db/etf-catalog")>(), etfTopRated: async () => ({ groups: [], sample: false }) }));
vi.mock("@/data/held-signals", () => ({ currentSignals: (...args: unknown[]) => { order.events.push("signals:start"); return signals(...args); } }));
vi.mock("@/components/view-model", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/components/view-model")>();
  return { ...real, toRow: (...args: Parameters<typeof real.toRow>) => { presented.count++; return real.toRow(...args); } };
});
import Dashboard from "./page";

const env = { ...process.env };
const universe = async (count: number) => {
  const templates = await scoredUniverse();
  return Array.from({ length: count }, (_, index) => {
    const source = templates[index % templates.length];
    const ticker = `W${String(index + 1).padStart(4, "0")}`;
    return { instrument: { ...source.instrument, ticker, identity: { isin: `US${String(index).padStart(10, "0")}`, exchange: "NASDAQ", currency: "USD", symbol: ticker } }, result: { ...source.result, ticker } };
  });
};

beforeEach(() => { process.env.DATA_MODE = "db"; order.events = []; presented.count = 0; changes.mockResolvedValue([]); signals.mockResolvedValue([]); portfolio.mockResolvedValue(null); });
afterEach(() => { process.env = { ...env }; vi.clearAllMocks(); });

it("formats only the strip rows of a 540-ticker universe and keeps the full count", async () => {
  const rows = await universe(540);
  scores.mockResolvedValue({ rows, sample: false, lastUpdated: rows[0].result.asOf, stale: false });
  signals.mockResolvedValue(rows.map((row) => ({ symbol: row.instrument.ticker, asOf: row.result.asOf, action: "WATCH", ratings: { company: "Good", entry: "Good", catalyst: "Neutral" }, confirmedFields: [], ruleHits: [], reasons: [] })));
  const html = renderToStaticMarkup(await Dashboard({ params: Promise.resolve({ locale: "en" }) }));
  expect(presented.count).toBeLessThanOrEqual(SCORE_STRIP_LIMIT);
  expect(presented.count).toBeGreaterThan(0);
  expect(html).toContain("540 tickers");
  expect(html).toContain(`of 540`);
  expect(html.match(/href="\/en\/company\/W\d{4}"/g)?.length).toBe(presented.count);
});

it("ranks a signalled name before a higher-scoring collect-only name in the strip", async () => {
  const [extended, core] = await universe(2);
  extended.instrument.list = "extended";
  core.instrument.list = "core";
  extended.result = { ...extended.result, state: "Watch", ruleHits: extended.result.ruleHits.map((hit) => ({ ...hit, matched: true, unknown: false })) };
  core.result = { ...core.result, state: "Watch", ruleHits: core.result.ruleHits.map((hit) => ({ ...hit, matched: false, unknown: false })) };
  const rows = [extended, core];
  scores.mockResolvedValue({ rows, sample: false, lastUpdated: extended.result.asOf, stale: false });
  signals.mockResolvedValue([{ symbol: core.instrument.ticker, asOf: core.result.asOf, action: "WATCH", ratings: { company: "Good", entry: "Good", catalyst: "Neutral" }, confirmedFields: [], ruleHits: [], reasons: [] }]);
  const html = renderToStaticMarkup(await Dashboard({ params: Promise.resolve({ locale: "en" }) }));
  const links = [...html.matchAll(/href="\/en\/company\/(W\d{4})"/g)].map((match) => match[1]);
  expect(links).toEqual([core.instrument.ticker, extended.instrument.ticker]);
  expect(html).toContain("No signal yet (collect-only list)");
});

it("names a changed ticker outside the strip with its identity and broker symbol", async () => {
  const rows = await universe(60);
  const weakest = rows[2];
  weakest.result = { ...weakest.result, state: "Insufficient/invalid data", total: 0 };
  scores.mockResolvedValue({ rows, sample: false, lastUpdated: rows[0].result.asOf, stale: false });
  portfolio.mockResolvedValue({ asOf: rows[0].result.asOf, publishOn: rows[0].result.asOf, sample: false, series: [], weights: [{ symbol: "W0003", weightPercent: 5 }] });
  changes.mockResolvedValue([{ ticker: "W0003", from: "wait", to: "watch", asOf: rows[0].result.asOf }]);
  const html = renderToStaticMarkup(await Dashboard({ params: Promise.resolve({ locale: "en" }) }));
  expect(html).toContain("W3.DE");
  expect(html).toContain("US0000000002");
});

it("starts the signal read without waiting for the indexed series", async () => {
  const rows = await universe(3);
  scores.mockResolvedValue({ rows, sample: false, lastUpdated: rows[0].result.asOf, stale: false });
  portfolio.mockResolvedValue({ asOf: rows[0].result.asOf, publishOn: rows[0].result.asOf, sample: false, series: [], weights: [{ symbol: "W0001", weightPercent: 100 }] });
  await Dashboard({ params: Promise.resolve({ locale: "en" }) });
  expect(order.events).toContain("indexed:end");
  expect(order.events.indexOf("signals:start")).toBeLessThan(order.events.indexOf("indexed:end"));
  expect(signals).toHaveBeenCalledWith(rows[0].result.asOf, ["W0001", "W0002", "W0003"], ["W0001"]);
});
