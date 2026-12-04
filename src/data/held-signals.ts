import { getPool } from "../db/pool";
import { buildJudgeInput, signalInputFor } from "../db/judge-input";
import { signalFor, type Signal } from "../engine/signals";
import { volumeAccumulation } from "../engine/indicators";
import { computeTechnicals } from "./technicals";
import { latestScores } from "./store";
import { CACHE_TAGS, webCached } from "./web-cache";

export type CurrentSignal = Signal & { asOf: string; trendBroken: boolean | null };
const trendBroken = (technicals: { regime: string; vsMa200Percent: number | null; vsMa50Percent: number | null } | null) => technicals ? technicals.regime === "downtrend" || (technicals.vsMa200Percent !== null && (technicals.vsMa200Percent < 0 || (technicals.vsMa50Percent !== null && technicals.vsMa200Percent < technicals.vsMa50Percent))) : null;

async function loadCurrentSignals(asOf: string, tickers: readonly string[], held: readonly string[]): Promise<CurrentSignal[]> {
  if (!asOf || tickers.length === 0) return [];
  const names = [...new Set(tickers.map((symbol) => symbol.toUpperCase()))].sort();
  const heldSet = new Set(held.map((symbol) => symbol.toUpperCase()));
  if (process.env.DATA_MODE === "fixture") {
    const data = await latestScores();
    return data.rows.filter((row) => names.includes(row.instrument.ticker)).map(({ instrument, result }) => {
      const fundamentals = result.inputs.fundamentals;
      const values: Record<string, boolean | null> = {
        revenueAccelerating: fundamentals.revenueAccelerating ?? null,
        revenueDeclining: fundamentals.revenueDeclining,
        epsBeat: fundamentals.epsBeat,
        guidanceRaised: fundamentals.guidanceRaised,
        guidanceCut: result.consensusValues?.guidanceCut ?? null,
        productCatalyst: fundamentals.productCatalyst,
        insiderOrInstitutionalBuying: fundamentals.insiderOrInstitutionalAccumulation,
        sectorRotationIntoGrowth: result.inputs.macro.growthSectorRotation,
        dataTailwind: result.inputs.macro.dataTailwind,
      };
      const fields = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value, agreement: "data_rule", verified: value !== null, carriedFrom: null }]));
      const technicals = computeTechnicals(result.inputs.bars ?? []);
      const signal = signalFor({ symbol: instrument.ticker, held: heldSet.has(instrument.ticker) ? { valueEur: 1 } : null, score: { total: result.total, state: result.state, evidencedMax: result.evidencedMax }, ruleHits: result.ruleHits, fields, expiredFields: result.expiredFields ?? [], accumulationVolume: volumeAccumulation(result.inputs.bars ?? []).matched, technicals });
      return { ...signal, asOf: result.asOf, trendBroken: trendBroken(technicals) };
    });
  }
  const db = getPool();
  if (!db) return [];
  const data = await buildJudgeInput(db, asOf, new Date(), names.length, names, true);
  const set = new Set(names);
  return data.symbols.filter((symbol) => set.has(symbol.symbol)).map((symbol) => ({ ...signalFor({ ...signalInputFor(symbol), held: heldSet.has(symbol.symbol) ? { valueEur: 1 } : null }), asOf: symbol.score.asOf, trendBroken: trendBroken(symbol.technicals) }));
}

const cachedCurrentSignals = webCached(loadCurrentSignals, "current-ticker-signals", [CACHE_TAGS.scores, CACHE_TAGS.portfolio], { bypass: () => !getPool() });
export const currentSignals = (asOf: string, tickers: readonly string[], held: readonly string[] = []) => cachedCurrentSignals(asOf, [...new Set(tickers)].sort(), [...new Set(held)].sort());
export const currentHeldSignals = (asOf: string, held: readonly string[]) => currentSignals(asOf, held, held);
