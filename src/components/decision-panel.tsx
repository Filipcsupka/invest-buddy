import { dualWords } from "@/i18n/dual-score";
import type { TickerDecision, DecisionCheck, EntryPath } from "@/engine/ticker-decision";
import { decisionWords, checkLabel, pathLabel, verdictText } from "@/i18n/ticker-decision";
import { type Locale } from "@/i18n";
import { flags } from "@/config/flags";

export function DecisionPanel({ locale, decision, noSignal = false, drawdownRows }: { locale: Locale; decision: TickerDecision; noSignal?: boolean; drawdownRows?: { id: string; name: string; value: string }[] }) {
  const w = decisionWords(locale);
  const advice = flags().ADVICE_OUTPUT;
  const active: EntryPath = decision.path ?? "trend";
  const other: EntryPath = active === "trend" ? "drawdown" : "trend";
  const activeChecks = decision[active].checks;
  const inState = (state: DecisionCheck["state"]) => activeChecks.filter((check) => check.state === state);
  const open = [...inState("not-met"), ...inState("no-data")];
  const passed = inState("met");
  const activeIds = new Set(activeChecks.map((check) => check.id));
  const otherChecks = decision[other].checks.filter((check) => !activeIds.has(check.id));
  const list = (checks: DecisionCheck[]) => checks.length ? <ul>{checks.map((check) => {
    const rows = drawdownRows?.filter((item) => item.id === check.id || check.id === "drawdown-fundamentals" && (item.id === "drawdown-revenue" || item.id === "drawdown-positives")) ?? [];
    const label = w.checks[check.id as keyof typeof w.checks] ?? check.id;
    const detail = rows.map((row) => row.name === label ? row.value : `${row.name}: ${row.value}`).join("; ");
    const repeated = rows.length === 1 && rows[0].name === label;
    return <li key={check.id} data-check={check.state}>{label}: {checkLabel(locale, check.state)}{detail ? repeated ? ` (${detail})` : ` · ${detail}` : ""}</li>;
  })}</ul> : null;
  const path = (kind: EntryPath, checks: DecisionCheck[]) => <div data-path={kind} data-check={decision[kind].state}>
    <h3>{pathLabel(locale, kind)} · {checkLabel(locale, decision[kind].state)}</h3>
    {list(checks)}
  </div>;
  return <section className="co-card co-bento" aria-labelledby="decision-title" data-verdict={decision.verdict}>
    <h2 id="decision-title">{w.decision}: {verdictText(locale, decision, noSignal, advice)}{decision.path ? ` · ${pathLabel(locale, decision.path)}` : ""}</h2>
    {decision.held && (decision.verdict === "hold" || decision.verdict === "thesis-broken") ? <div data-held-status=""><h3>{w.held}</h3><p>{w.trendBreak}: {checkLabel(locale, decision.reason === "trend-break" ? "met" : decision.trend.checks.find((check) => check.id === "trend")?.state === "met" ? "not-met" : "no-data")}. {w.damageLabel}: {checkLabel(locale, decision.verdict === "thesis-broken" ? "met" : "not-met")}.</p></div> : null}
    {path(active, open)}
    {passed.length || otherChecks.length ? <details className="disclosure-block" data-all-checks="">
      <summary>{w.showAllChecks}</summary>
      {list(passed)}
      {otherChecks.length ? path(other, otherChecks) : null}
    </details> : null}
    <p className="small muted">{dualWords(locale).provenance}</p>
  </section>;
}
