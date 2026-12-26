import { expect, it } from "vitest";
import { scoredUniverse } from "@/data/scored";
import type { StoreRow } from "@/data/store";
import type { RuleStreak } from "@/db/rules-streak";
import type { PublicHorizon } from "@/data/public-horizons";
import { byScore, toRankRow, toRow, type RankRow, type ScreenRow } from "@/components/view-model";
import { dualScore } from "@/engine/dual-score";
import type { Signal } from "@/engine/signals";
import { filterScores, parseFilters, type Query, type ScannerFilters, type ScannerState } from "../scanner/filters";
import { type FloorMetrics } from "../scanner/floor";
import { matchesPreset, presets } from "../scanner/presets";
import { scannerListing } from "./rows";

const states: ScannerState[] = ["setup", "drawdown", "watch", "wait", "broken", "insufficient"];
const groupState = (row: ScreenRow): ScannerState => row.drawdownEntry ? "drawdown" : row.state;
const requestedPage = (value: Query["page"]) => {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return 1;
  const page = Number(raw);
  return Number.isSafeInteger(page) ? page : 1;
};

function legacy(rows: StoreRow[], filters: ScannerFilters, query: Query, held: Set<string>, streaks: Record<string, RuleStreak>, floorData: Record<string, FloorMetrics>, horizons: Record<string, PublicHorizon>, screenRow: (row: StoreRow) => ScreenRow) {
  const unfloored = filterScores(rows, { ...filters, floor: false, state: "" }, held, "en", streaks, floorData, horizons).map(screenRow).filter((row) => !filters.state || groupState(row) === filters.state);
  const stateBase = filterScores(rows, { ...filters, state: "" }, held, "en", streaks, floorData, horizons);
  const visible = filterScores(rows, { ...filters, state: "" }, held, "en", streaks, floorData, horizons).map(screenRow).filter((row) => !filters.state || groupState(row) === filters.state).sort((a, b) => {
    if (filters.sort === "score") return byScore(a, b);
    const field = { f: "fundamentals", t: "technical", m: "macro", ticker: "ticker", sector: "sector", state: "state" } as const;
    const key = field[filters.sort as keyof typeof field];
    const first = a[key], second = b[key];
    return (typeof first === "number" && typeof second === "number" ? second - first : String(first).localeCompare(String(second), "en")) || a.ticker.localeCompare(b.ticker);
  });
  const pages = Math.max(1, Math.ceil(visible.length / 20));
  const page = Math.min(requestedPage(query.page), pages);
  const start = (page - 1) * 20;
  const pageRows = visible.slice(start, start + 20);
  const presetCounts = Object.fromEntries(presets.map((preset) => [preset.id, rows.filter(({ result }) => matchesPreset(preset, result.ruleHits, streaks[result.ticker], horizons[result.ticker])).length]));
  const stateRows = stateBase.map(screenRow);
  const stateCounts = Object.fromEntries(states.map((state) => [state, stateRows.filter((row) => groupState(row) === state).length])) as Record<ScannerState, number>;
  return { unflooredCount: unfloored.length, stateBaseCount: stateBase.length, visible, pages, page, start, pageRows, presetCounts, stateCounts };
}

it("keeps 540-row scanner rows, order, pages, and counts identical to the existing calculation", async () => {
  const templates = await scoredUniverse();
  const rows: StoreRow[] = Array.from({ length: 540 }, (_, index) => {
    const source = templates[index % templates.length];
    const ticker = `W3${String(index + 1).padStart(4, "0")}`;
    return { instrument: { ...source.instrument, ticker, name: `${source.instrument.name} ${index}` }, result: { ...source.result, ticker } };
  });
  const held = new Set(rows.filter((_, index) => index % 13 === 0 || index % 17 === 0).map((row) => row.instrument.ticker));
  const floorData = Object.fromEntries(rows.map((row, index) => [row.instrument.ticker, index % 3 === 0 ? { avgDollarVolume: 1_000_000, marketCap: 500_000_000 } : index % 3 === 1 ? { avgDollarVolume: 3_000_000, marketCap: 500_000_000 } : { avgDollarVolume: null, marketCap: null }])) as Record<string, FloorMetrics>;
  const streaks = Object.fromEntries(rows.filter((_, index) => index % 7 === 0).map((row, index) => [row.instrument.ticker, { met: [], sinceDays: 2, atLeast: false, gained: index % 2 ? [] : ["earnings"], lost: index % 2 ? ["uptrend"] : [] }])) as Record<string, RuleStreak>;
  const horizons = Object.fromEntries(rows.filter((_, index) => index % 5 === 0).map((row, index) => [row.instrument.ticker, { ticker: row.instrument.ticker, profile: index % 2 ? "sustained" : "event_driven", values: {} }])) as Record<string, PublicHorizon>;
  const signalFor = (row: StoreRow) => {
    const index = Number(row.instrument.ticker.slice(2)) - 1;
    const action = index % 17 === 0 ? "THESIS_BROKEN" : index % 19 === 0 ? "HOLD" : index % 11 === 0 ? "ADD" : "WATCH";
    return index % 23 === 0 ? undefined : { symbol: row.instrument.ticker, asOf: row.result.asOf, action, ratings: { company: "Good", entry: "Good", catalyst: "Neutral" }, confirmedFields: ["epsBeat"], ruleHits: [], reasons: [] } as unknown as NonNullable<Parameters<typeof toRow>[2]>;
  };
  const screenRow = (row: StoreRow) => toRow("en", row, signalFor(row), held.has(row.instrument.ticker));
  const rankRow = (row: StoreRow) => toRankRow("en", row, signalFor(row), held.has(row.instrument.ticker));
  const rankOf = ({ ticker, sector, percent, fundamentals, technical, macro, state, drawdownEntry, noSignal }: ScreenRow): RankRow => ({ ticker, sector, percent, fundamentals, technical, macro, state, drawdownEntry, noSignal });
  const queries: Query[] = [
    {}, { page: "27" }, { floor: "off", source: "guide", sort: "ticker", page: "3" },
    { state: "setup", floor: "off", held: "yes", sort: "state", page: "2" },
    { q: "Cloud", min: "8", max: "25", f: "3", t: "2", m: "1", sort: "f", page: "3" },
    { preset: "growth-earnings", sector: "Cloud & SaaS", sort: "sector", page: "2" },
    { preset: "newly-meeting", sort: "m", page: "2" },
    { preset: "sustained-growers", sort: "t", page: "2" },
    { preset: "rules-lost", state: "watch", floor: "off", sort: "score", page: "999" },
  ];
  for (const query of queries) {
    const filters = parseFilters(query);
    const expected = legacy(rows, filters, query, held, streaks, floorData, horizons, screenRow);
    let presented = 0;
    const actual = scannerListing({ rows, filters, query, held, locale: "en", streaks, floorData, horizons, rankRow, screenRow: (row) => { presented++; return screenRow(row); } });
    expect(actual).toEqual({ ...expected, visible: expected.visible.map(rankOf) });
    expect(presented).toBe(expected.pageRows.length);
    expect(presented).toBeLessThanOrEqual(20);
  }
}, 30000);

it.each([
  ["data", "TOP-DATA"], ["technical", "TOP-TECH"], ["coverage", "TOP-COVERAGE"], ["verdict", "TOP-VERDICT"],
])("sorts by %s before paging and puts collect-only names without a signal last in both directions", async (sort, first) => {
  const template = (await scoredUniverse()).find(({ instrument }) => instrument.ticker === "NVDA")!;
  const tickers = [...Array.from({ length: 20 }, (_, i) => `BASE-${i}`), "TOP-DATA", "TOP-TECH", "TOP-COVERAGE", "TOP-VERDICT", "NO-SIGNAL"];
  const rows = tickers.map((ticker) => ({
    instrument: { ...template.instrument, ticker, list: ticker === "NO-SIGNAL" ? "extended" as const : template.instrument.list },
    result: { ...template.result, ticker },
  }));
  const scores = new Map([
    ["TOP-DATA", dualScore([{ id: "revenue-acceleration", matched: true }])],
    ["TOP-TECH", dualScore([{ id: "above-ma", matched: true }])],
    ["TOP-COVERAGE", dualScore([{ id: "revenue-acceleration" }, { id: "earnings" }, { id: "above-ma" }])],
  ]);
  const signalFor = ({ instrument, result }: StoreRow): (Signal & { asOf: string }) | undefined => instrument.ticker === "NO-SIGNAL" ? undefined : {
    symbol: instrument.ticker, asOf: result.asOf, action: instrument.ticker === "TOP-VERDICT" ? "ADD" : "WATCH",
    sizeTier: instrument.ticker === "TOP-VERDICT" ? "ADD_THIRD" : "NONE",
    amountMinEur: 0, amountMaxEur: 0, ratings: { company: "Good", entry: "Good", catalyst: "Neutral" },
    points: { company: 0, entry: 0, catalyst: 0 }, unconfirmed: false, carriedFrom: null, confirmedFields: [],
    reasons: [], ruleHits: [], ownerNotes: [], ruleConfigVersion: "test",
    scores: scores.get(instrument.ticker) ?? dualScore([]),
  };
  const listing = (query: Query) => scannerListing({
    rows, filters: parseFilters(query), query, held: new Set(), locale: "en", streaks: {}, floorData: {}, horizons: {},
    rankRow: (row) => toRankRow("en", row, signalFor(row), false),
    screenRow: (row) => toRow("en", row, signalFor(row), false),
    signalScores: (row) => signalFor(row)?.scores,
  });
  const firstPage = listing({ sort });
  const secondPage = listing({ sort, page: "2" });
  expect(firstPage.pageRows).toHaveLength(20);
  expect(firstPage.pageRows[0].ticker).toBe(first);
  expect(secondPage.pageRows).toHaveLength(5);
  expect(secondPage.pageRows.at(-1)?.ticker).toBe("NO-SIGNAL");
  expect(listing({ sort, dir: "asc", page: "2" }).pageRows.slice(-2).map((row) => row.ticker)).toEqual([first, "NO-SIGNAL"]);
});
