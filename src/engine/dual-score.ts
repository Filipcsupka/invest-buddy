import { SCORE_WEIGHTS } from "./score";

export const DATA_RULE_IDS = ["revenue-acceleration", "earnings", "catalyst", "accumulation"] as const;
export const TECHNICAL_RULE_IDS = ["above-ma", "uptrend", "green-volume", "dip"] as const;
export const MACRO_RULE_IDS = ["rotation", "macro-data"] as const;
type Hit = { id: string; matched?: boolean; unknown?: boolean };

function groupScore(ids: readonly (keyof typeof SCORE_WEIGHTS)[], hits: readonly Hit[]) {
  const byId = new Map(hits.map((hit) => [hit.id, hit]));
  const maximum = ids.reduce((sum, id) => sum + SCORE_WEIGHTS[id], 0);
  const known = ids.filter((id) => byId.has(id) && !byId.get(id)?.unknown);
  const earned = known.reduce((sum, id) => sum + (byId.get(id)?.matched ? SCORE_WEIGHTS[id] : 0), 0);
  const evidenced = known.reduce((sum, id) => sum + SCORE_WEIGHTS[id], 0);
  return { earned, maximum, percent: earned * 100 / maximum, evidenced, coverage: evidenced * 100 / maximum, unknown: ids.filter((id) => !known.includes(id)) };
}

export function dualScore(hits: readonly Hit[]) {
  return { data: groupScore(DATA_RULE_IDS, hits), technical: groupScore(TECHNICAL_RULE_IDS, hits), macro: groupScore(MACRO_RULE_IDS, hits) };
}
export type DualScore = ReturnType<typeof dualScore>;
