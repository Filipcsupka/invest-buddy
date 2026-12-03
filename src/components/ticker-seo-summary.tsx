import type { Locale } from "@/i18n";
import { tickerSeoText } from "@/seo/ticker-text";
import type { ScoreResult } from "@/engine";
import type { TickerDecision } from "@/engine/ticker-decision";

/** One neutral sentence block from the numbers, visible so the page text matches its meta description. */
export function TickerSeoSummary({ locale, ticker, name, result, stateLabel, decision }: { locale: Locale; ticker: string; name: string; result: Pick<ScoreResult, "state" | "asOf" | "ruleHits"> | null; stateLabel?: string; decision?: TickerDecision }) {
  const text = tickerSeoText(locale, ticker, name, result, decision ?? stateLabel);
  return text ? <p className="seo-summary" data-seo-summary="">{text.summary}</p> : null;
}
