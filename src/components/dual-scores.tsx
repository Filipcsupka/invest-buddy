import type { DualScore } from "@/engine/dual-score";
import type { Verdict } from "@/engine/ticker-decision";
import type { Locale } from "@/i18n";
import { dualAssessment, dualWords } from "@/i18n/dual-score";
import { ScorePair } from "./kit/score-pair";

export function ScoreAssessment({ locale, scores, drawdown = false, verdict }: { locale: Locale; scores: DualScore; drawdown?: boolean; verdict?: Verdict }) {
  const w = dualWords(locale);
  return <div className="dual-scores" data-score-assessment="">
    <p>{dualAssessment(locale, scores, drawdown, verdict)}</p>
    <p className="small muted">{w.macro}: {scores.macro.earned}/5 · {w.coverage}: {scores.macro.evidenced}/5</p>
  </div>;
}

export function DualScores({ locale, scores }: { locale: Locale; scores: DualScore }) {
  return <div className="dual-scores" data-dual-scores="">
    <ScorePair locale={locale} scores={scores} coverage="text" />
    <ScoreAssessment locale={locale} scores={scores} />
  </div>;
}
