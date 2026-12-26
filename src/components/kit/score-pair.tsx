import type { CSSProperties } from "react";
import type { DualScore } from "@/engine/dual-score";
import type { Locale } from "@/i18n";
import { dualWords } from "@/i18n/dual-score";
import { CoverageMeter, type ScoreArea } from "./coverage-meter";

export interface ScorePairProps {
  locale: Locale;
  scores: Pick<DualScore, ScoreArea>;
  coverage?: "pips" | "text" | "none";
  describedBy?: string;
}

export function ScorePair({ locale, scores, coverage = "pips", describedBy }: ScorePairProps) {
  const w = dualWords(locale);
  const areas = [
    { area: "data", label: w.companyShort, name: w.data },
    { area: "technical", label: w.technicalShort, name: w.technical },
  ] as const;
  return (
    <span className="kit-scorepair">
      {areas.map(({ area, label, name }) => {
        const { earned } = scores[area];
        const reading = `${earned}/10`;
        return (
          <span key={area} className="kit-scorepair-row" data-score={area}>
            <span className="kit-scorepair-meter" role="meter" aria-label={name} aria-valuemin={0} aria-valuemax={10} aria-valuenow={earned} aria-valuetext={reading} aria-describedby={describedBy}>
              <span className="kit-scorepair-label">{label}</span>{" "}
              <span className="kit-scorepair-track" style={{ "--value": earned * 10 } as CSSProperties} />
              <span className="kit-scorepair-value num">{reading}</span>
            </span>
            {coverage === "none" ? null : <CoverageMeter locale={locale} scores={scores} area={area} showText={coverage === "text"} />}
          </span>
        );
      })}
    </span>
  );
}
