import type { DualScore } from "@/engine/dual-score";
import { formatScorePercent, type Locale } from "@/i18n";
import { dualAssessment, dualWords } from "@/i18n/dual-score";

export function DualScores({ locale, scores, drawdown = false, compact = false }: { locale: Locale; scores: DualScore; drawdown?: boolean; compact?: boolean }) {
  const w = dualWords(locale);
  return <div className="dual-scores" data-dual-scores="" data-compact={compact || undefined}>
    <dl>{(["data", "technical"] as const).map((key) => <div key={key} data-score={key}>
      <dt>{w[key]}</dt><dd className="num"><strong>{formatScorePercent(locale, scores[key].percent)}</strong> · {scores[key].earned}/10</dd>
      <dd className="small muted">{w.coverage}: {scores[key].evidenced}/10</dd>
    </div>)}</dl>
    <p className={compact ? "small" : undefined}>{dualAssessment(locale, scores, drawdown)}</p>
    {!compact ? <p className="small muted">{w.macro}: {scores.macro.earned}/5 · {w.coverage}: {scores.macro.evidenced}/5</p> : null}
  </div>;
}
