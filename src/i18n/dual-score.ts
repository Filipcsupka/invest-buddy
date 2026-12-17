import type { Locale } from "./index";
import type { DualScore } from "../engine/dual-score";

export const dualWords = (locale: Locale) => locale === "sk" ? {
  data: "Údaje o firme", technical: "Technické skóre", coverage: "Pokrytie dôkazmi", dataCoverage: "Pokrytie údajov", technicalCoverage: "Pokrytie techniky", macro: "Makro kontext", overdue: "Po platnosti", missing: "Chýbajúce údaje", lastKnown: "Posledné overené zistenia", verified: "Overené", basis: "Dátum podkladu", context: "Historický kontext sa do aktuálneho skóre nezapočítava a nepotvrdzuje nový vstup.",
  policy: "Údaje o firme sú prvý filter: aspoň 6/10 bodov a pokrytie aspoň 8/10. Bežný vstup potrebuje aspoň 5/10 technických bodov a vstupné kontroly. Potvrdený vstup po poklese môže prejsť aj pri slabom technickom skóre. Ide o produktové pravidlá podľa príručky, bez overeného tvrdenia o výnosoch.",
  provenance: "Údaje: zrýchlenie tržieb 4, EPS alebo výhľad 3, overený katalyzátor 2, objemový ukazovateľ akumulácie alebo overené nákupy insiderov 1. Technické: nad MA 3, rastový trend 3, objem v rastové dni 2, pokles v trende 2. Makro 5 bodov je samostatný kontext. Názor AI nepridáva body.",
} : {
  data: "Company data", technical: "Technical score", coverage: "Evidence coverage", dataCoverage: "Data coverage", technicalCoverage: "Technical coverage", macro: "Macro context", overdue: "Overdue", missing: "Missing evidence", lastKnown: "Last verified findings", verified: "Verified", basis: "Evidence date", context: "Historical context does not count toward the current score or confirm a new entry.",
  policy: "Company data is the first filter: at least 6/10 points and at least 8/10 coverage. Ordinary entry needs at least 5/10 core Technical points and entry checks. A confirmed quality drawdown entry can pass with a weak Technical score. These are product rules derived from the Guide, with no validated return claim.",
  provenance: "Data: revenue acceleration 4, EPS or guidance 3, verified catalyst 2, volume accumulation proxy or verified insider buying 1. Technical: above MAs 3, uptrend 3, green-day volume 2, dip in trend 2. Macro 5 points is separate context. AI opinion awards no points.",
};

export function bothConfirmed(scores: DualScore): boolean {
  return scores.data.evidenced >= 8 && scores.technical.evidenced >= 10 && scores.data.earned >= 6 && scores.technical.earned >= 5;
}

export function dualAssessment(locale: Locale, scores: DualScore, drawdown = false): string {
  if (scores.data.evidenced < 8 || scores.technical.evidenced < 10) return locale === "sk" ? "Dôkazy sú neúplné: skontrolujte chýbajúce údaje a údaje po platnosti pred hodnotením sily firmy." : "Evidence is incomplete: review missing and overdue inputs before judging company strength.";
  if (bothConfirmed(scores)) return locale === "sk" ? "Údaje o firme aj technický vstup sú potvrdené; rozhodnutie závisí aj od vstupných kontrol." : "Company data and technical entry are both confirmed; entry checks also determine the verdict.";
  if (scores.data.earned >= 6) return drawdown ? locale === "sk" ? "Údaje o firme sú potvrdené; slabé technické skóre povoľuje potvrdený vstup po poklese." : "Company data is confirmed; the confirmed quality drawdown path permits a weak Technical score." : locale === "sk" ? "Údaje o firme sú potvrdené, technický vstup je slabý; vstup po poklese nie je potvrdený." : "Company data is confirmed, technical entry is weak; a quality drawdown entry is not confirmed.";
  if (scores.technical.earned >= 5) return locale === "sk" ? "Technický rast bez potvrdenia údajmi o firme; nový vstup nie je prípustný." : "Technical rally without company data confirmation; a new entry is ineligible.";
  return locale === "sk" ? "Doložené údaje o firme a technické podmienky nespĺňajú vstupné prahy." : "Evidenced company data and technical conditions do not meet entry thresholds.";
}
