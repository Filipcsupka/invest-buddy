import { getPool } from "../db/pool";
import { buildJudgeInput, signalInputFor } from "../db/judge-input";
import { signalFor, type Signal } from "../engine/signals";
import { CACHE_TAGS, webCached } from "./web-cache";

async function loadHeldSignals(asOf: string, held: readonly string[]): Promise<Signal[]> {
  const db = getPool();
  if (!db || !asOf || held.length === 0) return [];
  const names = [...new Set(held.map((symbol) => symbol.toUpperCase()))].sort();
  const data = await buildJudgeInput(db, asOf, new Date(), names.length, names, true);
  const set = new Set(names);
  return data.symbols.filter((symbol) => set.has(symbol.symbol)).map((symbol) => signalFor({ ...signalInputFor(symbol), held: { valueEur: 1 } }));
}

const cachedHeldSignals = webCached(loadHeldSignals, "current-held-signals", [CACHE_TAGS.scores, CACHE_TAGS.portfolio], { bypass: () => !getPool() });
export const currentHeldSignals = (asOf: string, held: readonly string[]) => cachedHeldSignals(asOf, [...new Set(held)].sort());
