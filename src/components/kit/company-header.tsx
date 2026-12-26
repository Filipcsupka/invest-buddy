import type { ReactNode } from "react";
import type { ScoreArea } from "./coverage-meter";
import type { DualScore } from "@/engine/dual-score";
import type { Locale } from "@/i18n";
import { IconHeld } from "./kit-icons";
import { ScorePair } from "./score-pair";
import { VerdictChip, type VerdictChipProps } from "./verdict-chip";

interface CompanySummary {
  locale: Locale;
  ticker: string;
  name?: string | null;
  verdict: VerdictChipProps["verdict"];
  verdictLabel: string;
  scores?: Pick<DualScore, ScoreArea>;
  flag?: string;
  describedBy?: string;
}

export type CompanyHeaderProps = CompanySummary & (
  | { variant: "card" }
  | { variant?: "page"; className?: string; action?: ReactNode; assessment?: ReactNode; children?: ReactNode }
);

export function CompanyHeader(props: CompanyHeaderProps) {
  const { locale, ticker, verdict, verdictLabel, scores, describedBy } = props;
  const name = props.name && props.name !== ticker ? props.name : null;
  if (props.variant === "card") {
    return (
      <span className="kit-company" data-variant="card">
        <span className="kit-company-id">
          <span className="kit-company-ticker">{ticker}</span>
          {name ? <span className="kit-company-name">{name}</span> : null}
          {props.flag ? (
            <span className="kit-flag" title={props.flag}>
              <IconHeld />
              <span className="visually-hidden">{props.flag}</span>
            </span>
          ) : null}
        </span>
        <VerdictChip verdict={verdict} label={verdictLabel} size="sm" describedBy={describedBy} />
        {scores ? <ScorePair locale={locale} scores={scores} describedBy={describedBy} /> : null}
      </span>
    );
  }
  return (
    <header className={["kit-company", props.className].filter(Boolean).join(" ")} data-variant="page">
      <div className="kit-company-main">
        <div className="kit-company-title">
          <h1 className="title">
            <span className="title-ticker">{ticker}</span>
            {name ? <span className="title-name">{name}</span> : null}
          </h1>
          {props.action}
        </div>
        <p className="kit-company-status">
          <VerdictChip verdict={verdict} label={verdictLabel} describedBy={describedBy} />
          {props.flag ? (
            <span className="kit-flag">
              <IconHeld />
              <span className="kit-flag-label">{props.flag}</span>
            </span>
          ) : null}
        </p>
        {props.children}
      </div>
      {scores || props.assessment ? (
        <div className="kit-company-scores">
          {scores ? <ScorePair locale={locale} scores={scores} coverage="text" describedBy={describedBy} /> : null}
          {props.assessment}
        </div>
      ) : null}
    </header>
  );
}
