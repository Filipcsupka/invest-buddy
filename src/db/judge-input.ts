import { eodhdPrivateUse } from "../data/eodhd-private-use";
import type pg from "pg";
import type { ScoreResult } from "../engine";
import { computeSignals, SIGNAL_RULES, type Signal, type SignalSymbolInput } from "../engine/signals";
import { volumeAccumulation } from "../engine/indicators";
import { computeTechnicals, type Bar, type Technicals } from "../data/technicals";
import { evidencedMaxOf } from "../engine/relative";
import { DRAWDOWN_ENTRY_52W, DRAWDOWN_ENTRY_63D, STABLE_GROWTH_DIP_PP } from "../engine/drawdown-config";
import { loadSplitActions } from "./corporate-actions";
import { splitAdjustedBars } from "../data/split-adjust";
import { carryForwardEnabled, carryState } from "../data/carry-forward";
import { freshnessDays } from "../data/evidence";
import { CITABLE_AGREEMENTS, SEC_PUBLIC_URL } from "../data/sources";
import { eventNote, loadMacroEvents, upcomingMacroEvents } from "../data/macro-calendar";
import { latestBaseline, type Baseline } from "./portfolio-baseline";
import { scoredMember } from "./universe";
import { trimmedAudit } from "../data/audit-sql";
import { latestIdeaPerSymbol, ideaSignature, type IdeaAction, type Idea, type SizeTier } from "./ideas";

/** The benchmark every idea is compared against: the default home for money that has no better use. */
export const BENCHMARK = { symbol: "CSPX", description: "S&P 500 UCITS ETF, the default home for money that has no better use" } as const;
export const DEFAULT_MAX_SYMBOLS = 12;
export const MAX_EVIDENCE_PER_SYMBOL = 8;
/** Agreements that stand as verified facts. Their evidence refs may be cited. */
/** Primary documents behind the flags: the earnings release exhibit and the 10-Q. */
export const PRIMARY_DOC_TYPES = ["8-K EX-99.1", "8-K EX-99.2", "10-Q"] as const;
const BENCH_SPY = "SPY";

export interface JudgeField { value: boolean | null; agreement: string; verified: boolean; carriedFrom: string | null; reason: string }
export interface JudgeEvidence { url: string; field: string; label: string | null; publishedAt: string | null; quote: string | null }
/** A stored, display-allowed SEC document of the symbol. */
export interface PrimaryDoc { url: string; docType: string; publishedAt: string }
export interface JudgeResearchFact { claim: string; kind: string; sourceClass: string; url: string; date: string; readingLabel: string; confirmed: boolean; quote: string }
export interface JudgeStructuredFact { source: "eodhd"; kind: "revenue" | "eps" | "insider" | "catalyst"; asOf: string; observedOn: string; value: unknown; unit?: string; currency?: string; provenance: string }
export interface JudgeSymbol {
  symbol: string; name: string; sector: string; tier: number | null;
  held: { valueEur: number; weightPercent: number } | null;
  score: { total: number; technical: number; fundamentals: number; macro: number; state: string; evidencedMax?: number; pullbackInUptrend: boolean; asOf: string };
  invalidReasons: string[];
  macroInputs: { growthSectorRotation: boolean | null; dataTailwind: boolean | null } | null;
  ruleInputs: ScoreResult["inputs"]["fundamentals"] | null;
  accumulationVolume?: boolean | null;
  /** Derived chart numbers only. The raw price series never leaves the database (Twelve Data free plan terms). */
  technicals: Technicals | null;
  matchedRules: string[];
  /** Rule hits of the Guide score (id, points, matched, unknown): the signal ratings are derived from them. */
  ruleHits: { id: string; points: number; matched: boolean; unknown?: boolean }[];
  fields: Record<string, JudgeField>;
  expiredFields: string[];
  carriedFrom: string | null;
  evidence: JudgeEvidence[];
  researchFacts: JudgeResearchFact[];
  structuredFacts: JudgeStructuredFact[];
}
export interface JudgeSignal extends Signal { signature: string }
export interface JudgePrevious { symbol: string; asOf: string; action: IdeaAction; setup: Idea["setup"]; signature: string; sizeTier: SizeTier | null }
export interface JudgeInput {
  asOf: string;
  generatedAt: string;
  ruleConfigVersion: string;
  benchmark: typeof BENCHMARK;
  portfolio: (Omit<Baseline, "positions"> & { investedEur: number; positions: { symbol: string; valueEur: number; quantity?: number }[] }) | null;
  symbols: JudgeSymbol[];
  /** Action, size tier and ratings for each symbol, from data only. Owner amounts are calculated separately for the private view. The judge can only downgrade to WATCH. */
  signals: JudgeSignal[];
  previousIdeas: JudgePrevious[];
}

const round = (v: number, d = 2) => Number(v.toFixed(d));

interface ConsensusRow { as_of?: string; symbol: string; field: string; value: boolean | null; agreement: string; verified: boolean; reason: string; carried_from: string | null; evidence_refs: { url?: string; claim?: string; publishedAt?: string; fiscalPeriod?: string; quote?: string }[] }
interface ScoreRow { ticker: string; name: string; sector: string; tier: number | null; audit: ScoreResult }

type SectorBenchmark = Pick<Technicals, "benchmarkDrawdown52wPercent" | "benchmarkDrawdown63Percent" | "benchmarkKind52w" | "benchmarkKind63d">;
const sectorBenchmarks = new WeakMap<object, Map<string, Promise<Map<string, SectorBenchmark>>>>();
const knownSector = (sector: string | null) => Boolean(sector?.trim()) && !["unknown", "unclassified"].includes(sector!.trim().toLowerCase());

async function adjustedBars(pool: Pick<pg.Pool, "query">, tickers: string[], asOf: string): Promise<Map<string, Bar[]>> {
  const rows = tickers.length ? await pool.query<{ ticker: string; bar_date: string; open: string; high: string; low: string; close: string; volume: string }>(
    `SELECT ticker, bar_date::text, open, high, low, close, volume FROM daily_bars WHERE ticker = ANY($1) AND bar_date <= $2 AND bar_date >= ($2::date - 420) ORDER BY ticker, bar_date`, [[...new Set(tickers)], asOf]) : { rows: [] };
  const bars = new Map<string, Bar[]>();
  for (const b of rows.rows) (bars.get(b.ticker) ?? bars.set(b.ticker, []).get(b.ticker)!).push({ date: b.bar_date, open: Number(b.open), high: Number(b.high), low: Number(b.low), close: Number(b.close), volume: Number(b.volume) });
  const actions = await loadSplitActions(pool, [...bars.keys()], asOf);
  for (const [ticker, series] of bars) bars.set(ticker, splitAdjustedBars(series, actions.get(ticker) ?? []));
  return bars;
}

async function cachedSectorBenchmarks(pool: Pick<pg.Pool, "query">, asOf: string, sector: string, peers: ScoreRow[]): Promise<Map<string, SectorBenchmark>> {
  const cache = sectorBenchmarks.get(pool) ?? new Map<string, Promise<Map<string, SectorBenchmark>>>();
  sectorBenchmarks.set(pool, cache);
  const key = JSON.stringify([asOf, sector]);
  const existing = cache.get(key);
  if (existing) return existing;
  const pending = (async () => {
    const bars = await adjustedBars(pool, peers.map((peer) => peer.ticker), asOf);
    const result = new Map<string, SectorBenchmark>();
    for (const peer of peers) {
      const technicals = computeTechnicals(bars.get(peer.ticker) ?? [], null, peers.filter((other) => other.ticker !== peer.ticker).map((other) => bars.get(other.ticker) ?? []));
      if (technicals) result.set(peer.ticker, { benchmarkDrawdown52wPercent: technicals.benchmarkDrawdown52wPercent, benchmarkDrawdown63Percent: technicals.benchmarkDrawdown63Percent, benchmarkKind52w: technicals.benchmarkKind52w, benchmarkKind63d: technicals.benchmarkKind63d });
    }
    return result;
  })();
  cache.set(key, pending);
  if (cache.size > 32) cache.delete(cache.keys().next().value!);
  try { return await pending; }
  catch (error) { cache.delete(key); throw error; }
}

/** Which symbols go to the judge: held names, names with an earlier idea, and names in the Setup or Watch state. Capped at `max`. */
export function pickSymbols(rows: ScoreRow[], held: Set<string>, previous: Set<string>, max = DEFAULT_MAX_SYMBOLS, requested: Set<string> = new Set(), drawdown: Set<string> = new Set()): ScoreRow[] {
  const wanted = (r: ScoreRow) => requested.has(r.ticker) || held.has(r.ticker) || previous.has(r.ticker) || drawdown.has(r.ticker) || r.audit.state === "Setup met (>=18)" || r.audit.state === "Watch";
  return rows.filter(wanted).sort((a, b) => Number(requested.has(b.ticker)) - Number(requested.has(a.ticker)) || Number(held.has(b.ticker)) - Number(held.has(a.ticker)) || Number(drawdown.has(b.ticker)) - Number(drawdown.has(a.ticker)) || b.audit.total - a.audit.total || a.ticker.localeCompare(b.ticker)).slice(0, max);
}

const refLabel = (ref: { url?: string; fiscalPeriod?: string }): string | null =>
  ref.url && SEC_PUBLIC_URL.test(ref.url) ? "SEC XBRL" : ref.fiscalPeriod?.startsWith("Form 4") ? "SEC Form 4" : null;
const docLabel = (docType: string): string => (docType === "10-Q" ? "10-Q" : "Earnings release");

/**
 * The links the judge may cite for one symbol: every verified finding's refs (agree, verified_single, xbrl_override, data_rule) whose url is a stored
 * display-allowed document or public SEC XBRL data, plus EODHD refs in private mode and the symbol's own earnings exhibit and 10-Q. Deduplicated by url, newest first, capped.
 * Alpha Vantage, FRED and VIX urls are not display-allowed, so they never appear.
 */
export function collectEvidence(consensus: ConsensusRow[], displayUrls: Set<string>, primaryDocs: PrimaryDoc[] = []): JudgeEvidence[] {
  const all: JudgeEvidence[] = [];
  for (const c of [...consensus].sort((x, y) => x.field.localeCompare(y.field))) {
    if (!c.verified || !CITABLE_AGREEMENTS.has(c.agreement)) continue;
    for (const e of c.evidence_refs ?? []) {
      if (!e.url || !(displayUrls.has(e.url) || SEC_PUBLIC_URL.test(e.url) || (eodhdPrivateUse() && e.url.startsWith("https://eodhd.com/")))) continue;
      all.push({ url: e.url, field: c.field, label: refLabel(e), publishedAt: e.publishedAt ?? null, quote: e.quote ? e.quote.slice(0, 240) : null });
    }
  }
  for (const d of primaryDocs) all.push({ url: d.url, field: "primarySource", label: docLabel(d.docType), publishedAt: d.publishedAt, quote: null });
  const seen = new Set<string>();
  const unique = all.filter((e) => !seen.has(e.url) && !!seen.add(e.url));
  return unique.map((e, i) => ({ e, i })).sort((a, b) => (b.e.publishedAt ?? "").localeCompare(a.e.publishedAt ?? "") || a.i - b.i).map((x) => x.e).slice(0, MAX_EVIDENCE_PER_SYMBOL);
}

export function shapeSymbol(row: ScoreRow, consensus: ConsensusRow[], baseline: Baseline | null, invested: number, technicals: Technicals | null, displayUrls: Set<string> = new Set(), primaryDocs: PrimaryDoc[] = [], researchFacts: JudgeResearchFact[] = [], structuredFacts: JudgeStructuredFact[] = [], accumulationVolume = volumeAccumulation(row.audit.inputs?.bars ?? []).matched, evaluationDate = row.audit.asOf): JudgeSymbol {
  const a = row.audit;
  const pos = baseline?.positions.find((p) => p.symbol === row.ticker);
  const fields: Record<string, JudgeField> = {};
  const expiredFields = new Set(a.expiredFields ?? []);
  for (const c of consensus) {
    const state = carryForwardEnabled() && c.as_of ? carryState({ ...c, as_of: c.as_of, agent_values: {}, evidence_refs: c.evidence_refs.map((ref) => ({ ...ref, url: ref.url ?? "" })) }, evaluationDate) : null;
    if (state?.state === "expired") expiredFields.add(c.field);
    fields[c.field] = { value: expiredFields.has(c.field) ? null : c.value, agreement: c.agreement, verified: !expiredFields.has(c.field) && c.verified, carriedFrom: state && state.state !== "fresh" ? state.carriedFrom : c.carried_from, reason: c.reason.slice(0, 200) };
  }
  const evidence = collectEvidence(consensus.filter((row) => !expiredFields.has(row.field)), displayUrls, primaryDocs);
  const carried = Object.values(fields).map((f) => f.carriedFrom).filter((d): d is string => !!d).sort();
  return {
    symbol: row.ticker, name: row.name, sector: row.sector, tier: row.tier,
    held: pos ? { valueEur: pos.valueEur, weightPercent: invested > 0 ? round((pos.valueEur / invested) * 100, 1) : 0 } : null,
    score: { total: a.total, technical: a.technical, fundamentals: a.fundamentals, macro: a.macro, state: a.state, evidencedMax: a.evidencedMax ?? evidencedMaxOf(a.ruleHits), pullbackInUptrend: a.pullbackInUptrend, asOf: a.asOf },
    invalidReasons: a.invalidReasons, macroInputs: a.inputs?.macro ?? null, ruleInputs: a.inputs?.fundamentals ?? null, technicals, accumulationVolume,
    matchedRules: a.ruleHits.filter((r) => r.matched).map((r) => r.id),
    ruleHits: a.ruleHits.map((r) => ({ id: r.id, points: r.points, matched: r.matched, detail: r.detail, ...(r.unknown ? { unknown: true } : {}) })),
    fields, expiredFields: [...expiredFields].sort(), carriedFrom: carried[0] ?? null,
    evidence, researchFacts, structuredFacts,
  };
}

export const signalInputFor = (s: JudgeSymbol): SignalSymbolInput => ({ symbol: s.symbol, held: null, score: { total: s.score.total, state: s.score.state, evidencedMax: s.score.evidencedMax ?? evidencedMaxOf(s.ruleHits) }, ruleHits: s.ruleHits, fields: Object.fromEntries(Object.entries(s.fields).map(([k, f]) => [k, { value: f.value, agreement: f.agreement, verified: f.verified, carriedFrom: f.carriedFrom }])), expiredFields: s.expiredFields, technicals: s.technicals, accumulationVolume: s.accumulationVolume, revenueGrowthCurrent: s.ruleInputs?.revenueGrowthCurrent ?? null, revenueGrowthPrior: s.ruleInputs?.revenueGrowthPrior ?? null });

/** Deterministic public signals. The owner's baseline is not an action or amount input; the private allocation page handles amounts. */
export function signalsFor(symbols: JudgeSymbol[], portfolio: JudgeInput["portfolio"], eventNote: string | null = null): JudgeSignal[] {
  void portfolio;
  const inputs = symbols.map(signalInputFor);
  const sigs = computeSignals(inputs, null, undefined, eventNote);
  return sigs.map((s) => ({ ...s, signature: ideaSignature({ action: s.action, setup: s.ratings, sizeTier: s.sizeTier, drawdownEntry: s.reasons.some((reason) => reason.startsWith("Drawdown entry:")) }) }));
}

export async function buildJudgeInput(pool: Pick<pg.Pool, "query">, asOf: string, now = new Date(), maxSymbols = DEFAULT_MAX_SYMBOLS, requested: string[] = [], requestedOnly = false): Promise<JudgeInput> {
  const baseline = await latestBaseline(pool, asOf);
  const previous = await latestIdeaPerSymbol(pool);
  const targets = new Set(requested.map((symbol) => symbol.toUpperCase()));
  const scoreScope = `FROM score_results s
    JOIN instruments i ON i.ticker=s.ticker JOIN universe_membership m ON m.ticker=i.ticker
    WHERE s.as_of <= $1 AND s.as_of >= ($1::date - 10) AND s.as_of >= m.valid_from AND ${scoredMember()}
      AND m.valid_from <= $1::date AND (m.valid_to IS NULL OR m.valid_to > $1::date)
    ORDER BY s.ticker, s.as_of DESC`;
  const scoreQuery = requestedOnly
    ? `SELECT picked.ticker, picked.name, picked.sector, picked.tier,
        CASE WHEN picked.ticker = ANY($2::text[]) THEN ${trimmedAudit("picked.audit", 0)} ELSE NULL END AS audit
        FROM (SELECT DISTINCT ON (s.ticker) s.ticker, i.name, i.sector, m.tier, s.audit ${scoreScope}) picked ORDER BY picked.ticker`
    : `SELECT DISTINCT ON (s.ticker) s.ticker, i.name, i.sector, m.tier, ${trimmedAudit("s.audit", 0)} AS audit ${scoreScope}`;
  const scores = await pool.query<ScoreRow>(scoreQuery, requestedOnly ? [asOf, [...targets]] : [asOf]);
  const targetSectors = new Set(scores.rows.filter((row) => targets.has(row.ticker) && knownSector(row.sector)).map((row) => row.sector));
  const barTickers = (requestedOnly ? scores.rows.filter((row) => targets.has(row.ticker)) : scores.rows).map((row) => row.ticker);
  const bars = await adjustedBars(pool, scores.rows.length ? [...barTickers, BENCH_SPY] : [], asOf);
  const benchmarks = new Map<string, SectorBenchmark>();
  if (requestedOnly) for (const sector of targetSectors) {
    const cached = await cachedSectorBenchmarks(pool, asOf, sector, scores.rows.filter((row) => row.sector === sector));
    for (const [ticker, benchmark] of cached) benchmarks.set(ticker, benchmark);
  }
  const drawdown = new Set((requestedOnly ? [] : scores.rows).filter((row) => {
    const t = computeTechnicals(bars.get(row.ticker) ?? [], bars.get(BENCH_SPY) ?? null);
    const f = row.audit.inputs?.fundamentals;
    if (!f) return false;
    const growth = f.revenueAccelerating === true || (f.revenueDeclining === false && f.revenueGrowthCurrent !== null && f.revenueGrowthPrior !== null && f.revenueGrowthCurrent > 0 && f.revenueGrowthCurrent >= f.revenueGrowthPrior - STABLE_GROWTH_DIP_PP);
    const positives = Number(growth) + Number(f.epsBeat === true) + Number(f.guidanceRaised === true) + Number(f.insiderOrInstitutionalAccumulation === true);
    return t && ((t.belowHigh52wPercent ?? 0) >= DRAWDOWN_ENTRY_52W * 100 || (t.belowHigh63Percent ?? 0) >= DRAWDOWN_ENTRY_63D * 100) && (t.stabilisedHigherLow || (t.vsMa20Percent ?? 0) > 0) && positives >= 2 && f.revenueDeclining !== true && f.earningsMissAndGuidanceCut !== true && f.narrativeChanged !== true;
  }).map((row) => row.ticker));
  const held = new Set((baseline?.positions ?? []).map((p) => p.symbol));
  const picked = pickSymbols(requestedOnly ? scores.rows.filter((row) => targets.has(row.ticker)) : scores.rows, held, new Set(previous.map((p) => p.symbol)), maxSymbols, targets, drawdown);
  const tickers = picked.map((r) => r.ticker);
  // Only point-in-time vendor rows already stored by collectors reach the private judge.
  const structured = new Map<string, JudgeStructuredFact[]>();
  if (tickers.length && eodhdPrivateUse()) {
    const add = (symbol: string, fact: JudgeStructuredFact) => structured.set(symbol, [...(structured.get(symbol) ?? []), fact]);
    const revenue = await pool.query<{ ticker: string; period_end: string; filed: string; observed_on: string; value: string; unit: string; accession: string }>(
      `SELECT DISTINCT ON (ticker,period_end) ticker,period_end::text,filed::text,first_seen_at::date::text AS observed_on,value::text,unit,accession
       FROM fundamentals_pit WHERE ticker=ANY($1::text[]) AND source_id='eodhd' AND concept='Revenues'
       AND period_end<=$2::date AND filed<=$2::date AND first_seen_at::date<=$2::date ORDER BY ticker,period_end,filed DESC,id DESC`, [tickers, asOf]);
    for (const row of revenue.rows.filter((item, index, all) => all.slice(index + 1).filter((next) => next.ticker === item.ticker).length < 4)) add(row.ticker, { source: "eodhd", kind: "revenue", asOf: row.period_end, observedOn: row.observed_on, value: Number(row.value), unit: row.unit, provenance: row.accession });
    const eps = await pool.query<{ ticker: string; fiscal_date_ending: string; reported_date: string; observed_on: string; reported_eps: string | null; estimated_eps: string | null; surprise_pct: string | null }>(
      `SELECT DISTINCT ON (ticker,fiscal_date_ending) ticker,fiscal_date_ending::text,reported_date::text,observed_at::date::text AS observed_on,reported_eps::text,estimated_eps::text,surprise_pct::text
       FROM eps_history WHERE ticker=ANY($1::text[]) AND source_id='eodhd' AND fiscal_date_ending<=$2::date AND reported_date<=$2::date AND observed_at::date<=$2::date
       ORDER BY ticker,fiscal_date_ending,observed_at DESC`, [tickers, asOf]);
    for (const row of eps.rows.filter((item, index, all) => all.slice(index + 1).filter((next) => next.ticker === item.ticker).length < 4)) add(row.ticker, { source: "eodhd", kind: "eps", asOf: row.reported_date, observedOn: row.observed_on, value: { reported: row.reported_eps === null ? null : Number(row.reported_eps), estimated: row.estimated_eps === null ? null : Number(row.estimated_eps), surprisePct: row.surprise_pct === null ? null : Number(row.surprise_pct) }, provenance: `eps_history:${row.fiscal_date_ending}` });
    const facts = await pool.query<{ symbol: string; fact_key: string; as_of: string; observed_on: string; value: unknown }>(
      `SELECT DISTINCT ON (symbol,fact_key) symbol,fact_key,as_of::text,computed_at::date::text AS observed_on,value
       FROM collected_facts WHERE symbol=ANY($1::text[]) AND source_id='eodhd' AND fact_key IN ('catalyst_8k_eodhd','insider_net_buy_90d')
       AND as_of<=$2::date AND computed_at::date<=$2::date ORDER BY symbol,fact_key,as_of DESC`, [tickers, asOf]);
    for (const row of facts.rows) add(row.symbol, { source: "eodhd", kind: row.fact_key.includes("insider") ? "insider" : "catalyst", asOf: row.as_of, observedOn: row.observed_on, value: row.value, provenance: `collected_facts:${row.fact_key}` });
  }
  const consensus = picked.length ? await pool.query<ConsensusRow>(`SELECT DISTINCT ON (symbol, field) symbol, field, as_of::text, value, agreement, verified, reason, carried_from::text, evidence_refs
    FROM consensus_findings WHERE symbol = ANY($1) AND as_of <= $2 ORDER BY symbol, field, as_of DESC`, [tickers, asOf]) : { rows: [] as ConsensusRow[] };
  const evidenceUrls = [...new Set(consensus.rows.flatMap((row) => row.evidence_refs ?? []).map((ref) => ref.url).filter((url): url is string => !!url))];
  const cleared = evidenceUrls.length ? await pool.query<{ url: string }>(`SELECT d.url FROM source_documents d
    WHERE d.url = ANY($1::text[]) AND d.meta->>'display_allowed' = 'true'`, [evidenceUrls]) : { rows: [] as { url: string }[] };
  const displayUrls = new Set(cleared.rows.map((row) => row.url));
  // The symbol's own earnings exhibit and 10-Q are the primary sources behind the flags. Latest of each kind inside the 100 day field window, display-allowed only.
  const docRows = picked.length ? await pool.query<{ symbol: string; doc_type: string; url: string; published_at: string }>(`SELECT DISTINCT ON (symbol, doc_type) symbol, doc_type, url, published_at::date::text AS published_at
    FROM source_documents WHERE symbol = ANY($1) AND doc_type = ANY($2::text[]) AND meta->>'display_allowed' = 'true'
    AND published_at::date <= $3::date AND published_at::date >= ($3::date - $4::int) ORDER BY symbol, doc_type, published_at DESC`, [tickers, [...PRIMARY_DOC_TYPES], asOf, freshnessDays.epsBeat]) : { rows: [] as { symbol: string; doc_type: string; url: string; published_at: string }[] };
  const primaryFor = (symbol: string): PrimaryDoc[] => {
    const docs = docRows.rows.filter((d) => d.symbol === symbol).map((d) => ({ url: d.url, docType: d.doc_type, publishedAt: d.published_at }));
    const release = docs.find((d) => d.docType === "8-K EX-99.1") ?? docs.find((d) => d.docType === "8-K EX-99.2");
    return [release, docs.find((d) => d.docType === "10-Q")].filter((d): d is PrimaryDoc => !!d);
  };
  const invested = (baseline?.positions ?? []).reduce((sum, p) => sum + p.valueEur, 0);
  const portfolio: JudgeInput["portfolio"] = baseline ? { asOf: baseline.asOf, source: baseline.source, currency: "EUR", cashEur: baseline.cashEur, monthlyContributionEur: baseline.monthlyContributionEur ?? null, investedEur: round(invested), positions: baseline.positions.map((p) => ({ symbol: p.symbol, valueEur: p.valueEur })) } : null;
  const macroEvents = await loadMacroEvents(pool, asOf);
  const symbols = picked.map((r) => {
    const technicals = computeTechnicals(bars.get(r.ticker) ?? [], bars.get(BENCH_SPY) ?? null, !requestedOnly && knownSector(r.sector) ? scores.rows.filter((peer) => peer.ticker !== r.ticker && peer.sector === r.sector).map((peer) => bars.get(peer.ticker) ?? []) : []);
    const benchmark = benchmarks.get(r.ticker);
    if (technicals && benchmark) {
      if (benchmark.benchmarkKind52w === "sector") { technicals.benchmarkDrawdown52wPercent = benchmark.benchmarkDrawdown52wPercent; technicals.benchmarkKind52w = "sector"; }
      if (benchmark.benchmarkKind63d === "sector") { technicals.benchmarkDrawdown63Percent = benchmark.benchmarkDrawdown63Percent; technicals.benchmarkKind63d = "sector"; }
    }
    return shapeSymbol(r, consensus.rows.filter((c) => c.symbol === r.ticker), baseline, invested, technicals, displayUrls, primaryFor(r.ticker), [], structured.get(r.ticker) ?? [], volumeAccumulation(bars.get(r.ticker) ?? []).matched, asOf);
  });
  return {
    asOf, generatedAt: now.toISOString(), ruleConfigVersion: SIGNAL_RULES.version, benchmark: BENCHMARK, portfolio, symbols,
    signals: signalsFor(symbols, portfolio, eventNote(upcomingMacroEvents(asOf, undefined, [], macroEvents))),
    previousIdeas: previous.map((p) => ({ symbol: p.symbol, asOf: p.asOf, action: p.action, setup: p.setup, signature: p.signature, sizeTier: p.sizeTier })),
  };
}
