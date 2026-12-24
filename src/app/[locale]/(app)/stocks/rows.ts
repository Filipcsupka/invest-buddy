import { byScore, type RankRow, type ScreenRow } from "@/components/view-model";
import type { StoreRow } from "@/data/store";
import type { PublicHorizon } from "@/data/public-horizons";
import type { RuleStreak } from "@/db/rules-streak";
import type { Locale } from "@/i18n";
import { filterScores, type Query, type ScannerFilters, type ScannerState } from "../scanner/filters";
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

export function scannerListing({ rows, filters, query, held, locale, streaks, floorData, horizons, rankRow, screenRow }: {
  rows: StoreRow[]; filters: ScannerFilters; query: Query; held: ReadonlySet<string>; locale: Locale;
  streaks: Readonly<Record<string, RuleStreak>>; floorData: Readonly<Record<string, FloorMetrics>>;
  horizons: Readonly<Record<string, PublicHorizon>>; rankRow: (row: StoreRow) => RankRow; screenRow: (row: StoreRow) => ScreenRow;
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
  const ordered = stateRows.filter(({ key }) => !filters.state || groupState(key) === filters.state).sort(({ key: a }, { key: b }) => {
    if (filters.sort === "score") return byScore(a, b);
    const field = { f: "fundamentals", t: "technical", m: "macro", ticker: "ticker", sector: "sector", state: "state" } as const;
    const name = field[filters.sort];
    const first = a[name], second = b[name];
    return (typeof first === "number" && typeof second === "number" ? second - first : String(first).localeCompare(String(second), locale)) || a.ticker.localeCompare(b.ticker);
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
