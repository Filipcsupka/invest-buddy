import type { ScoreResult } from "./types";
import { displayScore } from "./display-score";
import { SIGNAL_RULES, type Signal, type SignalRuleHit } from "./signals";
import { evidencedMaxOf, meetsGuidePoints, POINTS_MAX } from "./relative";
import { stateKey } from "../i18n/score-text";

export type Verdict = "buy" | "watch" | "hold" | "thesis-broken" | "insufficient";
export type EntryPath = "trend" | "drawdown";
export type CheckState = "met" | "not-met" | "no-data";
export type DecisionReason = "invalid-score" | "missing-signal" | "date-mismatch" | "rejection" | "missing-confirmation" | "missing-benchmark" | "trend-break" | "fundamental-damage" | "entry-check";
export interface DecisionCheck { id: string; state: CheckState; metrics?: SignalRuleHit["metrics"] }
export interface TickerDecision {
  ticker: string;
  asOf: string | null;
  verdict: Verdict;
  path: EntryPath | null;
  held: boolean;
  reason: DecisionReason;
  score: ReturnType<typeof displayScore>;
  coreMet: number;
  trend: { state: CheckState; checks: DecisionCheck[] };
  drawdown: { state: CheckState; checks: DecisionCheck[] };
  damage: string | null;
}

const buyActions = new Set(["START_POSITION", "ADD", "HIGH_CONVICTION_ADD"]);
const ratingRank = ["Weak", "Neutral", "Good", "Strong", "Very strong"];
const drawdownIds = ["drawdown-size", "drawdown-relative", "drawdown-fundamentals", "drawdown-stabilised"];

const hitState = (hit: SignalRuleHit | undefined): CheckState => !hit || hit.unknown ? "no-data" : hit.matched ? "met" : "not-met";
const aggregate = (checks: DecisionCheck[]): CheckState => checks.every((check) => check.state === "met") ? "met" : checks.some((check) => check.state === "not-met") ? "not-met" : "no-data";

export function tickerDecision(result: Pick<ScoreResult, "ticker" | "asOf" | "state" | "ruleHits" | "total" | "evidencedMax" | "invalidReasons" | "consensusValues"> | null, signal: (Signal & { asOf?: string; trendBroken?: boolean | null }) | null | undefined, held: boolean): TickerDecision {
  const score = displayScore(stateKey(result?.state ?? "Insufficient/invalid data"), result?.ruleHits ?? []);
  const hits = new Map((signal?.ruleHits ?? []).map((hit) => [hit.id, hit]));
  const drawdownChecks = drawdownIds.map((id) => ({ id, state: hitState(hits.get(id)), metrics: hits.get(id)?.metrics }));
  const evidenced = result ? result.evidencedMax ?? evidencedMaxOf(result.ruleHits) : POINTS_MAX;
  drawdownChecks.push(
    { id: "add-share", state: result && evidenced ? meetsGuidePoints(result.total, evidenced, SIGNAL_RULES.minScoreForAdd) ? "met" : "not-met" : "no-data", metrics: { earned: result?.total ?? null, evidenced } },
    { id: "drawdown-coverage", state: result ? evidenced >= SIGNAL_RULES.minEvidencedPoints ? "met" : "not-met" : "no-data", metrics: { evidenced } },
  );
  const enoughFields = (signal?.confirmedFields?.length ?? 0) >= SIGNAL_RULES.minConfirmedKeyFields;
  const rating = (key: "company" | "entry") => signal?.ratings ? ratingRank.indexOf(signal.ratings[key]) >= ratingRank.indexOf("Good") : false;
  const trendChecks: DecisionCheck[] = [
    { id: "company", state: signal?.ratings ? rating("company") ? "met" : "not-met" : "no-data" },
    { id: "entry", state: signal?.ratings ? rating("entry") ? "met" : "not-met" : "no-data" },
    { id: "confirmed", state: signal?.confirmedFields ? enoughFields ? "met" : "not-met" : "no-data", metrics: { count: signal?.confirmedFields?.length ?? null } },
    { id: "add-share", state: result && evidenced ? meetsGuidePoints(result.total, evidenced, SIGNAL_RULES.minScoreForAdd) ? "met" : "not-met" : "no-data", metrics: { earned: result?.total ?? null, evidenced } },
    { id: "start-share", state: result && evidenced ? meetsGuidePoints(result.total, evidenced, SIGNAL_RULES.minScoreForBuy) && evidenced >= SIGNAL_RULES.minEvidencedPoints ? "met" : "not-met" : "no-data", metrics: { evidenced } },
    { id: "trend", state: !signal || signal.trendBroken === null || signal.trendBroken === undefined ? "no-data" : signal.trendBroken ? "not-met" : "met" },
  ];
  const mismatch = Boolean(result && signal && signal.asOf && (signal.symbol !== result.ticker || signal.asOf !== result.asOf));
  const invalid = !result || stateKey(result.state) === "insufficient" || !result.asOf || !signal?.asOf || mismatch || score.state === "insufficient";
  const drawdown = drawdownChecks.every((check) => check.state === "met");
  const buy = Boolean(signal && buyActions.has(signal.action));
  const path = !invalid && buy ? drawdown ? "drawdown" : "trend" : null;
  const rejected = result?.state === "Criteria broken" || signal?.action === "THESIS_BROKEN";
  const verdict: Verdict = invalid ? "insufficient" : held && signal?.action === "THESIS_BROKEN" ? "thesis-broken" : buy ? "buy" : held && signal?.action === "HOLD" ? "hold" : "watch";
  const reason: DecisionReason = invalid ? mismatch ? "date-mismatch" : !signal?.asOf ? "missing-signal" : "invalid-score" : rejected ? held ? "fundamental-damage" : "rejection" : verdict === "hold" && signal?.trendBroken ? "trend-break" : signal?.unconfirmed ? "missing-confirmation" : drawdownChecks.find((check) => check.id === "drawdown-relative")?.state === "no-data" ? "missing-benchmark" : "entry-check";
  const damage = result?.consensusValues?.guidanceCut ? "guidance-cut" : result?.consensusValues?.revenueDeclining ? "revenue-decline" : result?.consensusValues?.narrativeChanged ? "story-change" : rejected ? "rejection-rule" : null;
  return { ticker: result?.ticker ?? signal?.symbol ?? "", asOf: result?.asOf ?? null, verdict, path, held, reason, score, coreMet: (result?.ruleHits ?? []).filter((hit) => hit.matched && score.coreTotal && !["catalyst", ...drawdownIds].includes(hit.id)).length, trend: { state: invalid ? "no-data" : path === "trend" ? "met" : aggregate(trendChecks), checks: invalid ? trendChecks.map((check) => ({ ...check, state: "no-data" as const })) : trendChecks }, drawdown: { state: invalid ? "no-data" : aggregate(drawdownChecks), checks: invalid ? drawdownChecks.map((check) => ({ ...check, state: "no-data" as const })) : drawdownChecks }, damage };
}
