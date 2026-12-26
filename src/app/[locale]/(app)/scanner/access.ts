import type { Viewer } from "@/viewer/viewer";
import type { ScannerFilters } from "./filters";
import type { PresetId } from "./presets";

/** Presets that need the stored rules streak. Paid (segment scanner-streak). */
export const CHANGE_PRESETS: readonly PresetId[] = ["newly-meeting", "rules-lost"];
export const isChangePreset = (id: string): boolean => (CHANGE_PRESETS as readonly string[]).includes(id);

const isOwnerSort = (sort: string | undefined) => sort === "f" || sort === "t" || sort === "m";
export const canUseGuideFilters = (viewer: Viewer) => viewer.owner === true && !viewer.preview;

/**
 * Free viewers keep search, state, sector, the floor toggle, the default sort and the rule presets.
 * The Guide score range, F/T/M minimums and F/T/M sorts require owner access. Source, held, other sorts and change presets require paid access.
 */
export function limitFiltersFor(viewer: Viewer, filters: ScannerFilters): ScannerFilters {
  const allowed = canUseGuideFilters(viewer) ? filters : {
    ...filters, min: null, max: null, f: null, t: null, m: null, sort: isOwnerSort(filters.sort) ? "score" as const : filters.sort,
  };
  if (viewer.tier !== "free") return allowed;
  return {
    ...allowed, held: false, source: "", sort: "score", ascending: false,
    preset: filters.preset && isChangePreset(filters.preset) ? "" : filters.preset,
  };
}
