import type { Locale } from "./index";

/** The ranked score strip on the dashboard. Counts and names come from the stored scores; the text only labels them. */
const en = {
  title: "Highest scores at a glance",
  note: "The {n} highest-scoring of {total} names in the latest scan, with their rule state. A score is the share of rule points met, not a forecast.",
  all: "All names are in the table below",
  ariaItem: "{ticker}, {state}, {score}",
};
const sk = {
  title: "Akcie s najvyšším skóre",
  note: "Akcie s najvyšším skóre z posledného hodnotenia ({n} z {total}) a ich stav podľa pravidiel. Skóre je podiel získaných bodov, nie predpoveď.",
  all: "Všetky firmy sú v tabuľke nižšie",
  ariaItem: "{ticker}, {state}, {score}",
};
export function getScoreStripMessages(locale: Locale) {
  return locale === "sk" ? sk : en;
}
