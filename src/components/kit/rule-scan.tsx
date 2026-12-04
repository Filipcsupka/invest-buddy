import type { CSSProperties } from "react";
import type { Locale } from "@/i18n";
import { CountUp } from "./count-up";

export interface RuleScanRow {
  id: string;
  name: string;
  /** Points the rule is worth. */
  max: number;
  result: "pass" | "fail" | "none";
  /** Spoken result, for example "Met", "Not met" or "No data". */
  word: string;
  partialEvidence?: { label: string; description: string };
}

export interface RuleScanProps {
  rows: RuleScanRow[];
  drawdownRows?: { id: string; name: string; value: string; result: "pass" | "fail" | "none"; word: string }[];
  drawdownTitle?: string;
  /** Score in percent, or null when there is none. */
  percent: number | null;
  locale: Locale;
  stateLabel: string;
  /** Caption under the score, for example "of points with data". */
  caption: string;
  /** Heading above the rows, for example "Rule scan". */
  title: string;
  noDataLabel: string;
  describedBy?: string;
  state?: string;
  hideHeadline?: boolean;
}

/**
 * A scan plate: a sweep passes over the nine core rules once on load and a sonar ring pings each rule that is met.
 * Every row keeps its name, points and result as text, so the plate is the full rule list in small, not only marks.
 */
export function RuleScan({ rows, drawdownRows, drawdownTitle, percent, locale, stateLabel, caption, title, noDataLabel, describedBy, state, hideHeadline = false }: RuleScanProps) {
  return (
    <section className="kit-scan" aria-label={title} aria-describedby={describedBy} data-state={state}>
      <span className="kit-scan-sweep" aria-hidden="true" />
      <header className="kit-scan-head">
        <p className="kit-scan-title">{title}</p>
        {hideHeadline ? null : <p className="kit-scan-score">
          {percent === null ? <span className="kit-scan-none">{noDataLabel}</span> : <CountUp value={Math.round(percent)} locale={locale} format="percent" motion="load" />}
          <span className="kit-scan-state">{stateLabel}</span>
        </p>}
        {hideHeadline ? null : <p className="kit-scan-caption">{caption}</p>}
      </header>
      <ol className="kit-scan-list">
        {rows.map((row, index) => (
          <li key={row.id} data-result={row.result} style={{ "--i": index } as CSSProperties}>
            <a href={`#rule-${row.id}`} aria-label={row.result === "none" && row.partialEvidence ? `${row.name}: ${row.partialEvidence.description}` : undefined}>
              <span className="kit-scan-ping" aria-hidden="true"><i /></span>
              <span className="kit-scan-name">{row.name}</span>
              <span className="kit-scan-pts num">{row.result === "none" ? row.partialEvidence?.label ?? noDataLabel : row.result === "pass" ? `+${row.max}` : `0 / ${row.max}`}</span>
              <span className="visually-hidden">{row.word}</span>
            </a>
            {row.result === "none" && row.partialEvidence ? <p className="small muted">{row.partialEvidence.description}</p> : null}
          </li>
        ))}
      </ol>
      {drawdownRows?.length ? <div className="kit-scan-drawdown"><p className="kit-scan-title">{drawdownTitle}</p><ul className="kit-scan-checks">{drawdownRows.map((row) => <li key={row.id} data-result={row.result}><span className="kit-scan-check-mark" role="img" aria-label={row.word}>{row.result === "pass" ? "✓" : row.result === "fail" ? "×" : "–"}</span><span>{row.name}</span><span className="num">{row.value}</span></li>)}</ul></div> : null}
    </section>
  );
}
