import type { RecordSignal } from "@/db/track-record";
import type { Verdict } from "@/engine/ticker-decision";
import { getMessages, type Locale } from "./index";
import { verdictLabel } from "./ticker-decision";

const scoreVerdicts = new Map<string, Verdict>([
  ["Setup met (>=18)", "buy"],
  ["Criteria broken", "thesis-broken"],
]);

const judgeVerdicts = new Map<string, Verdict>([
  ["START_POSITION", "buy"],
  ["ADD", "buy"],
  ["HIGH_CONVICTION_ADD", "buy"],
  ["THESIS_BROKEN", "thesis-broken"],
]);

/** Stored record codes are localized at the display edge. */
export function recordSignalDisplay(locale: Locale, signal: Pick<RecordSignal, "source" | "state">, adviceOutput: boolean) {
  const isScore = signal.source === "score";
  const verdicts = isScore ? scoreVerdicts : judgeVerdicts;
  const verdict = adviceOutput || isScore ? verdicts.get(signal.state) : undefined;
  const label = verdict ? verdictLabel(locale, verdict, adviceOutput) : getMessages(locale).trackRecord.ruleEvent;
  return { verdict, label };
}
