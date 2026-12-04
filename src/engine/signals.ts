import type { Technicals } from "../data/technicals";
import { CONFIRMED_FUNDAMENTAL_AGREEMENTS } from "./agreements";
import { meetsGuidePoints, POINTS_MAX } from "./relative";
import { DRAWDOWN_ENTRY_52W, DRAWDOWN_ENTRY_63D, SECTOR_EXCESS_MAX, STABLE_GROWTH_DIP_PP } from "./drawdown-config";

/**
 * Deterministic trade signals. Code decides the action, the size tier and the three ratings; the AI judge only explains them.
 * Pure: the same input gives the same output, whatever the order of the symbols. No clock, no randomness, no I/O.
 * Profit and loss on a position is never an input, so a falling price below cost cannot produce an add.
 *
 * The action comes from data alone: the rule score, the three ratings and confirmed evidence. The owner's portfolio never decides
 * a buy action or a size tier, so the same symbol gives the same buy signal with or without a baseline. "Held" is optional context
 * and may only relabel a non-buy outcome (HOLD or THESIS_BROKEN instead of WATCH).
 *
 * The three ratings are derived from the rule hits of the Guide score (see SIGNAL_RULES.companyThresholds); there is no second point table.
 *
 * Rules, in order, for each symbol (thresholds live in SIGNAL_RULES):
 *  1. Rejection (revenue declining, guidance cut, or the rule engine's "Criteria broken"): THESIS_BROKEN for a held name, WATCH otherwise.
 *  2. A qualifying drawdown with fresh positive fundamentals, confirmed key fields, a relative benchmark and stabilisation: ADD, tier ADD_THIRD.
 *  3. A broken trend needs stabilisation and a relative benchmark before an ordinary buy; otherwise HOLD for a held name, WATCH otherwise.
 *  4. Fewer than two confirmed key fields: WATCH, insufficient evidence.
 *  5. Ordinary ADD conditions: rule score at least 15, company and entry at least Good. START_POSITION needs 18. Not met: HOLD for a held name, WATCH otherwise.
 *     Score thresholds are shares of the evidenced points (EN45, src/engine/relative.ts): 15 and 18 of 25 on a fully evidenced ticker.
 *     START_POSITION and conviction also need at least 20 evidenced points. Without `score.evidencedMax` all 25 points count, as before.
 *  6. Conviction (score 18 or more, company, entry and catalyst at least Strong, a fresh confirmed EPS beat or guidance raise, no carried data):
 *       HIGH_CONVICTION_ADD, tier ADD_HALF (add about 1/2 of a full position).
 *     Good entry (entry at least Strong, or a pullback): ADD, tier ADD_THIRD (add about 1/3 of a full position).
 *     Otherwise START_POSITION with a tier by strength: FULL, STANDARD (about 2/3) or STARTER (about 1/3). Unconfirmed data caps it at STARTER.
 *  7. Owner amounts, for the private view only: with a portfolio baseline each tier maps to a share of available cash, capped by the
 *     position limit and the deploy limit. A band under the minimum becomes EUR 0. Amounts never change the action or the tier.
 *     Without a baseline they are 0.
 * CSPX_ALLOCATION is no longer produced. It depended on the owner's idle cash, so it belongs to the private owner view (task G4).
 * The value stays in ACTIONS so older stored ideas still parse.
 */
export const SIGNAL_RULES = {
  version: "2026-12-03.1",
  actionsOrder: ["HIGH_CONVICTION_ADD", "ADD", "START_POSITION"],
  /** InvestingGuide s6 and s8: START_POSITION needs 18; a score of 15 to 17 can qualify for ADD. */
  minScoreForBuy: 18,
  /** Guide section 8: an ADD alert needs score 15 or more; a BUY (START_POSITION) alert needs 18. */
  minScoreForAdd: 15,
  convictionScore: 18,
  /** Coverage guard (EN45): START_POSITION and conviction need at least this many evidenced points of 25. */
  minEvidencedPoints: 20,
  minConfirmedKeyFields: 2,
  keyFields: ["revenueAccelerating", "revenueDeclining", "epsBeat", "guidanceRaised", "guidanceCut", "productCatalyst"],
  /**
   * Ratings come from the Guide score (EN5): the rule hits of `score()`, with no point table of their own. Company is the fundamentals group
   * (revenue acceleration 4, earnings 3, catalyst 2, accumulation 1: 0 to 10). Catalyst is the event rules (catalyst 2, earnings 3, accumulation 1: 0 to 6),
   * and a rule that rests on carried data adds nothing to it. Entry is the Guide technical group (above both MAs 3, uptrend 3, green volume 2, dip 2: 0 to 10)
   * plus the named filters in ENTRY_FILTERS. A rating is the first band met, else Weak. Insider buying alone never reaches Strong.
   * A confirmed revenue decline or guidance cut caps the Company rating at Neutral.
   */
  companyThresholds: { "Very strong": 8, Strong: 6, Good: 4, Neutral: 0 },
  catalystThresholds: { "Very strong": 5, Strong: 4, Good: 2, Neutral: 0 },
  entryThresholds: { "Very strong": 9, Strong: 7, Good: 5, Neutral: 3 },
  /** Not Guide rules: kept from the earlier point table and owner-signed only as placeholders (EN2). They adjust the Entry points. */
  entryFilters: { rsiHealthyMin: 40, rsiHealthyMax: 60, rsiHealthy: 1, rsiExtended: 75, rsiExtendedPenalty: -2, rsiOversold: 30, rsiOversoldPenalty: -1, extendedAboveMa50Percent: 15, extendedPenalty: -2, relativeStrength20: 1, relativeStrength60: 1 },
  /** Not a Guide rule: a confirmed change of the company's story lowers the Company rating by one step (Guide s7 stop-adding list, EN9). */
  narrativeChangedLowersCompany: true,
  /**
   * START_POSITION tier by strength (placeholders, see docs/sizing-guide.md). FULL: score, company and catalyst at these levels with a fresh
   * confirmed EPS beat or guidance raise, whatever the entry. STANDARD: score and company at these levels. Anything else is STARTER.
   */
  startTiers: { full: { minScore: 18, company: "Very strong", catalyst: "Strong" }, standard: { minScore: 18, company: "Strong" } },
  /** Owner view only: shares of available cash per tier, [min, max], in percent. */
  ownerBands: { STARTER: [5, 10], STANDARD: [10, 20], FULL: [15, 30], ADD_THIRD: [8, 15], ADD_HALF: [15, 30] } as Record<string, [number, number]>,
  reducePercentOfPosition: [25, 50] as [number, number],
  minBuyEur: 20,
  maxPositionPercentOfInvested: 25,
  maxDeployPercentOfCash: 60,
} as const;
export type SignalRules = typeof SIGNAL_RULES;

export const ACTIONS = ["WATCH", "START_POSITION", "ADD", "HIGH_CONVICTION_ADD", "HOLD", "REDUCE", "THESIS_BROKEN", "CSPX_ALLOCATION"] as const;
export type SignalAction = (typeof ACTIONS)[number];
const BUY_ACTIONS: readonly SignalAction[] = ["START_POSITION", "ADD", "HIGH_CONVICTION_ADD"];
export type SignalRating = "Very strong" | "Strong" | "Good" | "Neutral" | "Weak";

/** Size as a share of a full position in the reader's own portfolio, never a currency amount. NONE: no new money. */
export const SIZE_TIERS = ["NONE", "STARTER", "STANDARD", "FULL", "ADD_THIRD", "ADD_HALF"] as const;
export type SizeTier = (typeof SIZE_TIERS)[number];
/** Share of a full position each tier stands for. ADD tiers come on top of an existing position. */
export const TIER_FRACTION: Record<SizeTier, string> = { NONE: "0", STARTER: "1/3", STANDARD: "2/3", FULL: "1", ADD_THIRD: "1/3", ADD_HALF: "1/2" };
/** The tiers each action may carry. Every action that is not a buy carries NONE. */
export const TIERS_FOR_ACTION: Record<SignalAction, readonly SizeTier[]> = {
  START_POSITION: ["STARTER", "STANDARD", "FULL"], ADD: ["ADD_THIRD"], HIGH_CONVICTION_ADD: ["ADD_HALF"],
  WATCH: ["NONE"], HOLD: ["NONE"], REDUCE: ["NONE"], THESIS_BROKEN: ["NONE"], CSPX_ALLOCATION: ["NONE"],
};
export const tierFits = (action: SignalAction, tier: SizeTier) => TIERS_FOR_ACTION[action].includes(tier);

const ORDER: SignalRating[] = ["Weak", "Neutral", "Good", "Strong", "Very strong"];
const atLeast = (r: SignalRating, min: SignalRating) => ORDER.indexOf(r) >= ORDER.indexOf(min);

export interface SignalRuleHit { id: string; points: number; matched: boolean; unknown?: boolean; detail?: string; metrics?: Record<string, number | boolean | string | null> }
export interface SignalField { value: boolean | null; agreement: string; verified: boolean; carriedFrom: string | null }
export interface SignalSymbolInput {
  symbol: string;
  /** Optional context from the owner's baseline. Only relabels a non-buy outcome; never changes a buy action or tier. */
  held: { valueEur: number } | null;
  /** evidencedMax: points with data out of 25 (ScoreResult.evidencedMax). Absent: all 25 count. */
  score: { total: number; state: string; evidencedMax?: number };
  /** Rule hits of the Guide score for this symbol (`ScoreResult.ruleHits`): the ratings are derived from them. */
  ruleHits: SignalRuleHit[];
  fields: Record<string, SignalField>;
  expiredFields: string[];
  technicals: Technicals | null;
  revenueGrowthCurrent?: number | null;
  revenueGrowthPrior?: number | null;
}
export interface SignalPortfolio { cashEur: number; investedEur: number; positions: { symbol: string; valueEur: number }[]; monthlyContributionEur?: number | null }
export interface Signal {
  symbol: string;
  action: SignalAction;
  sizeTier: SizeTier;
  /** Owner view only: EUR band from the private baseline, 0 without one. Never part of the public signal. */
  amountMinEur: number;
  amountMaxEur: number;
  ratings: { company: SignalRating; entry: SignalRating; catalyst: SignalRating };
  points: { company: number; entry: number; catalyst: number };
  unconfirmed: boolean;
  carriedFrom: string | null;
  confirmedFields: string[];
  /** Why the data gave this action and tier. Sent to the judge. */
  reasons: string[];
  ruleHits: SignalRuleHit[];
  /** Why the owner band was capped or zeroed. Private; not sent to the judge. */
  ownerNotes: string[];
  ruleConfigVersion: string;
}

const rate = (points: number, thresholds: Record<string, number>): SignalRating => {
  for (const name of ["Very strong", "Strong", "Good", "Neutral"] as const) if (points >= thresholds[name]) return name;
  return "Weak";
};
const cap = (r: SignalRating, max: SignalRating): SignalRating => (atLeast(r, max) ? max : r);

/** A field counts only when its agreement is in CONFIRMED_FUNDAMENTAL_AGREEMENTS (the same list the score inputs use), the quote was verified, and it has not expired. Returns its value, or null when it does not count. */
export function confirmed(input: SignalSymbolInput, name: string): boolean | null {
  const f = input.fields[name];
  if (!f || f.value === null || !f.verified || !CONFIRMED_FUNDAMENTAL_AGREEMENTS.includes(f.agreement) || input.expiredFields.includes(name)) return null;
  return f.value;
}

/** The consensus fields behind each Guide fundamentals rule, to tell whether a hit rests on carried data. */
const RULE_FIELDS: Record<string, readonly string[]> = {
  "revenue-acceleration": ["revenueAccelerating"], earnings: ["epsBeat", "guidanceRaised"], catalyst: ["productCatalyst"], accumulation: ["insiderOrInstitutionalBuying"],
};
const COMPANY_RULES = ["revenue-acceleration", "earnings", "catalyst", "accumulation"] as const;
const CATALYST_RULES = ["catalyst", "earnings", "accumulation"] as const;
const ENTRY_RULES = ["above-ma", "uptrend", "green-volume", "dip"] as const;

export function ratings(input: SignalSymbolInput, rules: SignalRules = SIGNAL_RULES) {
  const hit = (id: string) => (input.ruleHits ?? []).find((h) => h.id === id && h.matched);
  const sum = (ids: readonly string[], keep: (id: string) => boolean = () => true) => ids.reduce((n, id) => n + (keep(id) ? hit(id)?.points ?? 0 : 0), 0);
  const carried = (id: string) => (RULE_FIELDS[id] ?? []).some((name) => input.fields[name]?.value === true && Boolean(input.fields[name]?.carriedFrom));
  const growth = (ids: readonly string[]) => ids.some((id) => id !== "accumulation" && hit(id));

  const company = sum(COMPANY_RULES);
  const catalyst = sum(CATALYST_RULES, (id) => !carried(id));
  let companyRating = rate(company, rules.companyThresholds);
  let catalystRating = rate(catalyst, rules.catalystThresholds);
  // Guard: insider buying alone never reaches Strong. Dead with the shipped thresholds (1 point rates Neutral) but holds if they are lowered.
  if (!growth(COMPANY_RULES)) companyRating = cap(companyRating, "Good");
  if (!growth(CATALYST_RULES)) catalystRating = cap(catalystRating, "Good");
  if (COMPANY_RULES.some((id) => hit(id) && carried(id))) companyRating = cap(companyRating, "Good");
  // Conservative cap: a confirmed revenue decline or guidance cut keeps the Company rating at Neutral or below.
  if (confirmed(input, "revenueDeclining") === true || confirmed(input, "guidanceCut") === true) companyRating = cap(companyRating, "Neutral");
  if (rules.narrativeChangedLowersCompany && confirmed(input, "narrativeChanged") === true) companyRating = ORDER[Math.max(0, ORDER.indexOf(companyRating) - 1)];

  let entry = 0;
  const t = input.technicals, e = rules.entryFilters;
  if (t) {
    entry += sum(ENTRY_RULES);
    if (t.rsi14 !== null) entry += t.rsi14 > e.rsiExtended ? e.rsiExtendedPenalty : t.rsi14 < e.rsiOversold ? e.rsiOversoldPenalty : t.rsi14 >= e.rsiHealthyMin && t.rsi14 <= e.rsiHealthyMax ? e.rsiHealthy : 0;
    if (t.vsMa50Percent !== null && t.vsMa50Percent > e.extendedAboveMa50Percent) entry += e.extendedPenalty;
    if (t.relativeStrength20 !== null && t.relativeStrength20 > 0) entry += e.relativeStrength20;
    if (t.relativeStrength60 !== null && t.relativeStrength60 > 0) entry += e.relativeStrength60;
  }
  return {
    ratings: { company: companyRating, entry: t ? rate(entry, rules.entryThresholds) : ("Neutral" as SignalRating), catalyst: catalystRating },
    points: { company, entry, catalyst },
  };
}

/** The data-only part: action, tier, ratings and reasons for one symbol. No portfolio input. */
export function signalFor(s: SignalSymbolInput, rules: SignalRules = SIGNAL_RULES): Signal {
  const r = ratings(s, rules);
  const keyConfirmed = rules.keyFields.filter((k) => confirmed(s, k) !== null);
  const carriedDates = Object.values(s.fields).map((f) => f.carriedFrom).filter((d): d is string => !!d).sort();
  const sig: Signal = {
    symbol: s.symbol, action: "WATCH", sizeTier: "NONE", amountMinEur: 0, amountMaxEur: 0, ratings: r.ratings, points: r.points,
    unconfirmed: keyConfirmed.length < rules.minConfirmedKeyFields || rules.keyFields.some((k) => confirmed(s, k) !== null && s.fields[k]?.carriedFrom),
    carriedFrom: carriedDates[0] ?? null, confirmedFields: keyConfirmed, reasons: [], ruleHits: [], ownerNotes: [], ruleConfigVersion: rules.version,
  };
  const regime = s.technicals?.regime ?? null;
  const damage = confirmed(s, "revenueDeclining") === true || confirmed(s, "guidanceCut") === true || confirmed(s, "earningsMissAndGuidanceCut") === true || confirmed(s, "narrativeChanged") === true || r.ratings.company === "Weak" || s.score.state === "Criteria broken";
  const t = s.technicals;
  const trendBroken = regime === "downtrend" || (t?.vsMa200Percent != null && (t.vsMa200Percent < 0 || (t.vsMa50Percent != null && t.vsMa200Percent < t.vsMa50Percent)));
  const deep52 = t?.belowHigh52wPercent != null && t.belowHigh52wPercent >= DRAWDOWN_ENTRY_52W * 100;
  const deep63 = t?.belowHigh63Percent != null && t.belowHigh63Percent >= DRAWDOWN_ENTRY_63D * 100;
  const withinRelative = (stock: number | null | undefined, benchmark: number | null | undefined) => stock != null && benchmark != null && stock - benchmark <= SECTOR_EXCESS_MAX * 100 + 1e-8;
  const relative52 = deep52 && withinRelative(t?.belowHigh52wPercent, t?.benchmarkDrawdown52wPercent);
  const relative63 = deep63 && withinRelative(t?.belowHigh63Percent, t?.benchmarkDrawdown63Percent);
  const fresh = (field: string) => confirmed(s, field) === true && !s.fields[field]?.carriedFrom;
  const revenueKnown = confirmed(s, "revenueDeclining") === false && !s.fields.revenueDeclining?.carriedFrom;
  const positiveRevenue = revenueKnown && (fresh("revenueAccelerating") || (s.revenueGrowthCurrent != null && s.revenueGrowthPrior != null && s.revenueGrowthCurrent > 0 && s.revenueGrowthCurrent >= s.revenueGrowthPrior - STABLE_GROWTH_DIP_PP));
  const positives = Number(positiveRevenue) + Number(fresh("epsBeat")) + Number(fresh("guidanceRaised")) + Number(fresh("insiderOrInstitutionalBuying"));
  const stable = t?.stabilisedHigherLow === true || (t?.vsMa20Percent != null && t.vsMa20Percent > 0);
  const deep = deep52 || deep63;
  const evidenced = typeof s.score.evidencedMax === "number" && Number.isFinite(s.score.evidencedMax) ? Math.min(POINTS_MAX, Math.max(0, s.score.evidencedMax)) : POINTS_MAX;
  const partial = evidenced < POINTS_MAX;
  const meets = (guidePoints: number) => meetsGuidePoints(s.score.total, evidenced, guidePoints);
  const below = (guidePoints: number, name: string) => partial
    ? `Score ${s.score.total} of ${evidenced} evidenced points is below the ${name} share of ${guidePoints} of ${POINTS_MAX}.`
    : `Score ${s.score.total} is below the ${name} threshold of ${guidePoints}.`;
  const covered = evidenced >= rules.minEvidencedPoints;
  const drawdownConditions = !damage && revenueKnown && positives >= 2 && keyConfirmed.length >= rules.minConfirmedKeyFields && stable && (relative52 || relative63);
  sig.ruleHits.push(
    { id: "drawdown-size", points: 0, matched: deep, detail: `252-session ${t?.belowHigh52wPercent ?? "unknown"}% / ${DRAWDOWN_ENTRY_52W * 100}%; 63-session ${t?.belowHigh63Percent ?? "unknown"}% / ${DRAWDOWN_ENTRY_63D * 100}%`, metrics: { drop52: t?.belowHigh52wPercent ?? null, drop63: t?.belowHigh63Percent ?? null } },
    { id: "drawdown-relative", points: 0, matched: Boolean(relative52 || relative63), unknown: deep && !(relative52 || relative63) && ((deep52 && t?.benchmarkDrawdown52wPercent == null) || (deep63 && t?.benchmarkDrawdown63Percent == null)), detail: `Sector median or SPY; maximum excess ${SECTOR_EXCESS_MAX * 100} percentage points; 252-session benchmark ${t?.benchmarkDrawdown52wPercent ?? "unknown"}%; 63-session benchmark ${t?.benchmarkDrawdown63Percent ?? "unknown"}%`, metrics: { excess52: t?.belowHigh52wPercent != null && t.benchmarkDrawdown52wPercent != null ? t.belowHigh52wPercent - t.benchmarkDrawdown52wPercent : null, excess63: t?.belowHigh63Percent != null && t.benchmarkDrawdown63Percent != null ? t.belowHigh63Percent - t.benchmarkDrawdown63Percent : null, benchmark52: t?.benchmarkKind52w ?? null, benchmark63: t?.benchmarkKind63d ?? null } },
    { id: "drawdown-fundamentals", points: 0, matched: !damage && revenueKnown && positives >= 2 && keyConfirmed.length >= rules.minConfirmedKeyFields, detail: `${positives} fresh positive fundamentals; revenue known ${revenueKnown}; ${keyConfirmed.length} confirmed key fields; damage ${damage}`, metrics: { revenueKnown, positives, confirmedFields: keyConfirmed.length } },
    { id: "drawdown-stabilised", points: 0, matched: stable, detail: `Higher low ${t?.stabilisedHigherLow ?? "unknown"}; above MA20 ${t?.vsMa20Percent ?? "unknown"}%`, metrics: { higherLow: t?.stabilisedHigherLow ?? null, aboveMa20: t?.vsMa20Percent ?? null } },
  );
  if (damage) {
    sig.reasons.push(trendBroken || deep ? "Fundamental damage with a broken trend or a large drawdown breaks the thesis." : "Fundamental rejection criteria apply.");
    if (s.held) sig.action = "THESIS_BROKEN";
    return sig;
  }
  if (drawdownConditions && (!covered || !meets(rules.minScoreForAdd))) {
    if (!meets(rules.minScoreForAdd)) sig.reasons.push(below(rules.minScoreForAdd, "add"));
    if (!covered) sig.reasons.push(`Drawdown entry needs ${rules.minEvidencedPoints} of ${POINTS_MAX} points with data; only ${evidenced} are evidenced.`);
    if (s.held) sig.action = "HOLD";
    return sig;
  }
  if (drawdownConditions) {
    sig.action = "ADD";
    sig.sizeTier = "ADD_THIRD";
    const use52 = Boolean(relative52);
    sig.reasons.push(`Drawdown entry: ${use52 ? "252-session" : "63-session"} drop, ${(use52 ? t?.benchmarkKind52w : t?.benchmarkKind63d) === "sector" ? "sector-peer median" : "SPY"} comparison, ${positives} positive fundamentals and stabilisation.`);
    return sig;
  }
  if (deep) sig.reasons.push(`Drawdown entry is incomplete: ${relative52 || relative63 ? "relative loss passes" : "relative loss fails or has no benchmark"}; ${positives} positive fundamentals; ${stable ? "stabilised" : "not stabilised"}.`);
  if (trendBroken) {
    sig.reasons.push("Long-term trend is broken, while the company fundamentals remain intact.");
    if (!stable || !(withinRelative(t?.belowHigh52wPercent, t?.benchmarkDrawdown52wPercent) || withinRelative(t?.belowHigh63Percent, t?.benchmarkDrawdown63Percent))) {
      sig.reasons.push("A broken trend needs stabilisation and a sector-relative or SPY comparison before Buy.");
      if (s.held) sig.action = "HOLD";
      return sig;
    }
  }
  if (keyConfirmed.length < rules.minConfirmedKeyFields) { sig.reasons.push(`Insufficient evidence: ${keyConfirmed.length} confirmed key fields, ${rules.minConfirmedKeyFields} needed.`); return sig; }
  const setupOk = atLeast(r.ratings.company, "Good") && atLeast(r.ratings.entry, "Good");
  if (!setupOk || !meets(rules.minScoreForAdd)) {
    sig.reasons.push(setupOk ? below(rules.minScoreForAdd, "add") : "Buy conditions are not met.");
    if (s.held) sig.action = "HOLD";
    return sig;
  }
  const execution = confirmed(s, "epsBeat") === true || confirmed(s, "guidanceRaised") === true;
  const conviction = covered && meets(rules.convictionScore) && atLeast(r.ratings.company, "Strong") && atLeast(r.ratings.entry, "Strong") && atLeast(r.ratings.catalyst, "Strong") && execution && !sig.carriedFrom;
  if (conviction) { sig.action = "HIGH_CONVICTION_ADD"; sig.sizeTier = "ADD_HALF"; sig.reasons.push("Conviction conditions met."); return sig; }
  if (atLeast(r.ratings.entry, "Strong") || regime === "pullback") { sig.action = "ADD"; sig.sizeTier = "ADD_THIRD"; sig.reasons.push("Fundamentals hold and the entry is good."); return sig; }
  if (!covered || !meets(rules.minScoreForBuy)) {
    sig.reasons.push(covered
      ? `${below(rules.minScoreForBuy, "start").slice(0, -1)}; an add needs a strong entry or pullback.`
      : `Only ${evidenced} of ${POINTS_MAX} points have data, under the ${rules.minEvidencedPoints} needed to start; an add needs a strong entry or pullback.`);
    if (s.held) sig.action = "HOLD";
    return sig;
  }
  sig.action = "START_POSITION";
  const { full, standard } = rules.startTiers;
  if (sig.unconfirmed) { sig.sizeTier = "STARTER"; sig.reasons.push("Buy conditions met; unconfirmed or carried data keeps it to a starter."); }
  else if (meets(full.minScore) && atLeast(r.ratings.company, full.company) && atLeast(r.ratings.catalyst, full.catalyst) && execution) { sig.sizeTier = "FULL"; sig.reasons.push("Buy conditions met with very strong fundamentals and fresh execution."); }
  else if (meets(standard.minScore) && atLeast(r.ratings.company, standard.company)) { sig.sizeTier = "STANDARD"; sig.reasons.push("Buy conditions met with strong fundamentals."); }
  else { sig.sizeTier = "STARTER"; sig.reasons.push("Buy conditions met; starter position."); }
  return sig;
}

const band = (cash: number, [lo, hi]: [number, number]) => [Math.round((cash * lo) / 100), Math.round((cash * hi) / 100)] as [number, number];
const rank = (s: Signal) => SIGNAL_RULES.actionsOrder.indexOf(s.action as never);

/**
 * Owner view only. Fills amountMinEur/amountMaxEur from the private baseline. Changes nothing else: the action and tier stay as the data gave them.
 * Buys get a share of cash per tier, best signals first, capped by the position limit and the deploy limit; a band under the minimum is EUR 0.
 */
function ownerAmounts(signals: Signal[], inputs: Map<string, SignalSymbolInput>, portfolio: SignalPortfolio, rules: SignalRules) {
  const cash = portfolio.cashEur, invested = portfolio.investedEur;
  for (const sig of signals) {
    const held = inputs.get(sig.symbol)?.held?.valueEur ?? 0;
    if (sig.action === "REDUCE" && held > 0) {
      const [lo, hi] = rules.reducePercentOfPosition;
      sig.amountMinEur = Math.round((held * lo) / 100); sig.amountMaxEur = Math.round((held * hi) / 100);
    }
  }
  let deployed = 0;
  const deployCap = (cash * rules.maxDeployPercentOfCash) / 100;
  const buys = signals.filter((s) => rules.ownerBands[s.sizeTier]);
  buys.sort((a, b) => rank(a) - rank(b) || (inputs.get(b.symbol)?.score.total ?? 0) - (inputs.get(a.symbol)?.score.total ?? 0) || a.symbol.localeCompare(b.symbol));
  for (const sig of buys) {
    const held = inputs.get(sig.symbol)?.held?.valueEur ?? 0;
    let [lo, hi] = band(cash, rules.ownerBands[sig.sizeTier]);
    if (held > 0 && invested > 0) {
      const share = rules.maxPositionPercentOfInvested / 100;
      const room = Math.floor((share * invested - held) / (1 - share));
      if (room < hi) { hi = Math.max(room, 0); lo = Math.min(lo, hi); sig.ownerNotes.push(`Position limit of ${rules.maxPositionPercentOfInvested} percent of invested capital.`); }
    }
    if (deployed + hi > deployCap) { hi = Math.max(Math.floor(deployCap - deployed), 0); lo = Math.min(lo, hi); sig.ownerNotes.push(`Deploy limit of ${rules.maxDeployPercentOfCash} percent of cash.`); }
    if (hi < rules.minBuyEur) { sig.ownerNotes.push(`Band under the EUR ${rules.minBuyEur} minimum.`); continue; }
    sig.amountMinEur = Math.max(lo, rules.minBuyEur); sig.amountMaxEur = hi; deployed += hi;
  }
}

/** One signal per symbol, sorted by symbol. The portfolio only fills the private owner amounts; it never changes an action or a tier. */
export function computeSignals(symbols: SignalSymbolInput[], portfolio: SignalPortfolio | null, rules: SignalRules = SIGNAL_RULES, eventNote: string | null = null): Signal[] {
  const sorted = [...symbols].sort((a, b) => a.symbol.localeCompare(b.symbol));
  const out = sorted.map((s) => signalFor(s, rules));
  // Flag only: a macro event near a buy action adds a reason. The action and the tier stay as the data gave them.
  if (eventNote) for (const sig of out) if (BUY_ACTIONS.includes(sig.action)) sig.reasons.push(eventNote);
  if (portfolio) ownerAmounts(out, new Map(sorted.map((s) => [s.symbol, s])), portfolio, rules);
  else for (const sig of out) if (sig.sizeTier !== "NONE" || sig.action === "REDUCE") sig.ownerNotes.push("No portfolio baseline, so no owner amount.");
  return out;
}
