import { byScore, type RankRow, type ScreenRow } from "@/components/view-model";
import { dualScore, type DualScore } from "@/engine/dual-score";
import type { StoreRow } from "@/data/store";
import type { PublicHorizon } from "@/data/public-horizons";
import type { RuleStreak } from "@/db/rules-streak";
import type { Locale } from "@/i18n";
import { filterScores, isTableSort, type Query, type ScannerFilters, type ScannerState, type TableSort } from "../scanner/filters";
import type { FloorMetrics } from "../scanner/floor";
import { matchesPreset, presets } from "../scanner/presets";

const PAGE_SIZE = 20;
export const scannerStates: ScannerState[] = ["setup", "drawdown", "watch", "wait", "broken", "insufficient"];
export const groupState = (row: Pick<ScreenRow, "drawdownEntry" | "state">): ScannerState => row.drawdownEntry ? "drawdown" : row.state;

function requestedPage(value: Query["page"]): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return 1;
  const page = Number(raw);
  return Number.isSafeInteger(page) ? page : 1;
}

const legacySortField = { f: "fundamentals", t: "technical", m: "macro", ticker: "ticker", sector: "sector", state: "state" } as const;
const verdictRank: Record<ScannerState, number> = { setup: 5, drawdown: 5, watch: 4, wait: 3, broken: 2, insufficient: 1, ignore: 1 };

function tableSortValue(sort: TableSort, row: StoreRow, key: RankRow, signalScores: DualScore | undefined) {
  if (sort === "verdict") return verdictRank[groupState(key)];
  const scores = signalScores ?? dualScore(row.result.ruleHits ?? []);
  if (sort === "data") return scores.data.earned;
  if (sort === "technical") return scores.technical.earned;
  return scores.data.evidenced + scores.technical.evidenced;
}

export function scannerListing({ rows, filters, query, held, locale, streaks, floorData, horizons, rankRow, screenRow, signalScores }: {
  rows: StoreRow[]; filters: ScannerFilters; query: Query; held: ReadonlySet<string>; locale: Locale;
  streaks: Readonly<Record<string, RuleStreak>>; floorData: Readonly<Record<string, FloorMetrics>>;
  horizons: Readonly<Record<string, PublicHorizon>>; rankRow: (row: StoreRow) => RankRow; screenRow: (row: StoreRow) => ScreenRow;
  signalScores?: (row: StoreRow) => DualScore | undefined;
}) {
  const ranks = new WeakMap<StoreRow, RankRow>();
  const rank = (row: StoreRow) => {
    const saved = ranks.get(row);
    if (saved) return saved;
    const key = rankRow(row);
    ranks.set(row, key);
    return key;
  };
  const stateBase = filterScores(rows, { ...filters, state: "" }, held, locale, streaks, floorData, horizons);
  const stateRows = stateBase.map((row) => ({ row, key: rank(row) }));
  const withoutFloor = filters.floor ? filterScores(rows, { ...filters, floor: false, state: "" }, held, locale, streaks, floorData, horizons) : stateBase;
  const unflooredCount = filters.state ? withoutFloor.filter((row) => groupState(rank(row)) === filters.state).length : withoutFloor.length;
  const { sort, ascending } = filters;
  const ordered = stateRows.filter(({ key }) => !filters.state || groupState(key) === filters.state)
    .map((item) => ({
      ...item,
      sortValue: sort === "score" ? 0 : isTableSort(sort) ? tableSortValue(sort, item.row, item.key, signalScores?.(item.row)) : item.key[legacySortField[sort]],
    }))
    .sort(({ key: a, sortValue: first }, { key: b, sortValue: second }) => {
      if (sort === "score") return byScore(a, b);
      const noSignal = Number(a.noSignal === true) - Number(b.noSignal === true);
      const order = typeof first === "number" && typeof second === "number" ? second - first : String(first).localeCompare(String(second), locale);
      return noSignal || (ascending ? -order : order) || a.ticker.localeCompare(b.ticker);
    });
  const visible = ordered.map(({ key }) => key);
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const page = Math.min(requestedPage(query.page), pages);
  const start = (page - 1) * PAGE_SIZE;
  const pageRows = ordered.slice(start, start + PAGE_SIZE).map(({ row }) => screenRow(row));
  const presetCounts = Object.fromEntries(presets.map((preset) => [preset.id, rows.filter(({ result }) => matchesPreset(preset, result.ruleHits, streaks[result.ticker], horizons[result.ticker])).length]));
  const stateCounts = Object.fromEntries(scannerStates.map((state) => [state, 0])) as Record<ScannerState, number>;
  for (const { key } of stateRows) stateCounts[groupState(key)]++;
  return { unflooredCount, stateBaseCount: stateBase.length, visible, pages, page, start, pageRows, presetCounts, stateCounts };
}
