import { describe, expect, it } from "vitest";
import { recordSignalDisplay } from "./record-signal";

const recordedEvent = { en: "Recorded rule event", sk: "Zaznamenaná udalosť podľa pravidiel" };

const rows = [
  ["judge", "START_POSITION", "buy", "Buy", "Kúpiť"],
  ["judge", "ADD", "buy", "Buy", "Kúpiť"],
  ["judge", "HIGH_CONVICTION_ADD", "buy", "Buy", "Kúpiť"],
  ["judge", "THESIS_BROKEN", "thesis-broken", "Thesis broken", "Téza neplatí"],
  ["score", "Setup met (>=18)", "buy", "Buy", "Kúpiť"],
  ["score", "Criteria broken", "thesis-broken", "Thesis broken", "Téza neplatí"],
  ["judge", "REDUCE", undefined, recordedEvent.en, recordedEvent.sk],
  ["score", "Watch", undefined, recordedEvent.en, recordedEvent.sk],
] as const;

describe.each(["en", "sk"] as const)("stored record states in %s", (locale) => {
  it.each(rows)("maps %s state %s with advice on and off", (source, state, verdict, en, sk) => {
    const signal = { source, state };
    const label = locale === "en" ? en : sk;
    expect(recordSignalDisplay(locale, signal, true)).toEqual({ verdict, label });

    const withoutAdvice = source === "judge" ? recordedEvent[locale]
      : verdict === "buy" ? (locale === "en" ? "Conditions met" : "Podmienky splnené") : label;
    expect(recordSignalDisplay(locale, signal, false)).toEqual({
      verdict: source === "judge" ? undefined : verdict,
      label: withoutAdvice,
    });
  });
});
