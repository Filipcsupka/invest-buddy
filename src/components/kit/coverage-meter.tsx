import type { CSSProperties } from "react";
import type { DualScore } from "@/engine/dual-score";
import type { Locale } from "@/i18n";
import { dualWords } from "@/i18n/dual-score";

export type ScoreArea = "data" | "technical";

export interface CoverageMeterProps {
  locale: Locale;
  scores: Pick<DualScore, ScoreArea>;
  area: ScoreArea;
  showText?: boolean;
}

export function CoverageMeter({ locale, scores, area, showText = false }: CoverageMeterProps) {
  const w = dualWords(locale);
  const { evidenced } = scores[area];
  const label = `${area === "data" ? w.dataCoverage : w.technicalCoverage}: ${evidenced}/10`;
  return (
    <span className="kit-coverage" data-area={area} title={label}>
      <span className="kit-coverage-pips" role="img" aria-label={label} style={{ "--value": evidenced * 10 } as CSSProperties} />
      {showText ? <span className="kit-coverage-text" aria-hidden="true">{w.coverage}: {`${evidenced}/10`}</span> : null}
    </span>
  );
}
