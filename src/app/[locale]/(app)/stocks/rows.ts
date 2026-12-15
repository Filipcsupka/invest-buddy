import { byScore, type ScreenRow } from "@/components/view-model";
import type { StoreRow } from "@/data/store";
import type { PublicHorizon } from "@/data/public-horizons";
import type { RuleStreak } from "@/db/rules-streak";
import type { Locale } from "@/i18n";
import { filterScores, type Query, type ScannerFilters, type ScannerState } from "../scanner/filters";
import type { FloorMetrics } from "../scanner/floor";
import { matchesPreset, presets } from "../scanner/presets";

const PAGE_SIZE = 20;
export const scannerStates: ScannerState[] = ["setup", "drawdown", "watch", "wait", "broken", "insufficient"];
export const groupState = (row: ScreenRow): ScannerState => row.drawdownEntry ? "drawdown" : row.state;

function requestedPage(value: Query["page"]): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return 1;
  const page = Number(raw);
  return Number.isSafeInteger(page) ? page : 1;
}

export function scannerListing({ rows, filters, query, held, locale, streaks, floorData, horizons, screenRow }: {
  rows: StoreRow[]; filters: ScannerFilters; query: Query; held: ReadonlySet<string>; locale: Locale;
  streaks: Readonly<Record<string, RuleStreak>>; floorData: Readonly<Record<string, FloorMetrics>>;
  horizons: Readonly<Record<string, PublicHorizon>>; screenRow: (row: StoreRow) => ScreenRow;
}) {
  const models = new WeakMap<StoreRow, ScreenRow>();
  const project = (row: StoreRow) => {
    const saved = models.get(row);
    if (saved) return saved;
    const model = screenRow(row);
    models.set(row, model);
    return model;
  };
  const stateBase = filterScores(rows, { ...filters, state: "" }, held, locale, streaks, floorData, horizons);
  const stateRows = stateBase.map(project);
  const withoutFloor = filters.floor ? filterScores(rows, { ...filters, floor: false, state: "" }, held, locale, streaks, floorData, horizons) : stateBase;
  const unflooredCount = filters.state ? withoutFloor.filter((row) => groupState(project(row)) === filters.state).length : withoutFloor.length;
  const visible = stateRows.filter((row) => !filters.state || groupState(row) === filters.state).sort((a, b) => {
    if (filters.sort === "score") return byScore(a, b);
    const field = { f: "fundamentals", t: "technical", m: "macro", ticker: "ticker", sector: "sector", state: "state" } as const;
    const key = field[filters.sort];
    const first = a[key], second = b[key];
    return (typeof first === "number" && typeof second === "number" ? second - first : String(first).localeCompare(String(second), locale)) || a.ticker.localeCompare(b.ticker);
  });
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const page = Math.min(requestedPage(query.page), pages);
  const start = (page - 1) * PAGE_SIZE;
  const pageRows = visible.slice(start, start + PAGE_SIZE);
  const presetCounts = Object.fromEntries(presets.map((preset) => [preset.id, rows.filter(({ result }) => matchesPreset(preset, result.ruleHits, streaks[result.ticker], horizons[result.ticker])).length]));
  const stateCounts = Object.fromEntries(scannerStates.map((state) => [state, 0])) as Record<ScannerState, number>;
  for (const row of stateRows) stateCounts[groupState(row)]++;
  return { unflooredCount, stateBaseCount: stateBase.length, visible, pages, page, start, pageRows, presetCounts, stateCounts };
}
