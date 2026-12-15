import { dualWords } from "@/i18n/dual-score";
import type { TickerDecision, DecisionCheck } from "@/engine/ticker-decision";
import { decisionSentence, decisionWords, checkLabel, pathLabel, verdictLabel } from "@/i18n/ticker-decision";
import { type Locale } from "@/i18n";
import { flags } from "@/config/flags";

export function DecisionPanel({ locale, decision, drawdownRows }: { locale: Locale; decision: TickerDecision; drawdownRows?: { id: string; name: string; value: string; word: string }[] }) {
  const w = decisionWords(locale);
  const advice = flags().ADVICE_OUTPUT;
  const checkText = (check: DecisionCheck) => w.checks[check.id as keyof typeof w.checks] ?? check.id;
  const path = (kind: "trend" | "drawdown", checks: DecisionCheck[]) => {
    const state = decision[kind].state;
    return <div key={kind} data-path={kind} data-check={state}>
      <h3>{pathLabel(locale, kind)} · {checkLabel(locale, state)}</h3>
      <ul>{checks.map((check) => {
        const rows = drawdownRows?.filter((item) => item.id === check.id || check.id === "drawdown-fundamentals" && (item.id === "drawdown-revenue" || item.id === "drawdown-positives")) ?? [];
        const label = checkText(check);
        const detail = rows.map((row) => row.name === label ? row.value : `${row.name}: ${row.value}`).join("; ");
        const repeated = rows.length === 1 && rows[0].name === label;
        return <li key={check.id} data-check={check.state}>{label}: {checkLabel(locale, check.state)}{detail ? repeated ? ` (${detail})` : ` · ${detail}` : ""}</li>;
      })}</ul>
    </div>;
  };
  return <section className="co-card co-bento" aria-labelledby="decision-title" data-verdict={decision.verdict}>
    <h2 id="decision-title">{w.decision}: {verdictLabel(locale, decision.verdict, advice)}{decision.path ? ` · ${pathLabel(locale, decision.path)}` : ""}</h2>
    <p>{decisionSentence(locale, decision)}</p>
    {decision.held && (decision.verdict === "hold" || decision.verdict === "thesis-broken") ? <div data-held-status=""><h3>{w.held}</h3><p>{w.trendBreak}: {checkLabel(locale, decision.reason === "trend-break" ? "met" : decision.trend.checks.find((check) => check.id === "trend")?.state === "met" ? "not-met" : "no-data")}. {w.damageLabel}: {checkLabel(locale, decision.verdict === "thesis-broken" ? "met" : "not-met")}.</p></div> : null}
    {path("trend", decision.trend.checks)}
    {path("drawdown", decision.drawdown.checks)}
    <p className="small muted">{dualWords(locale).provenance}</p>
  </section>;
}
