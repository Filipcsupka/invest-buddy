import type { Locale } from "./index";
import type { DualScore } from "../engine/dual-score";
import type { Verdict } from "../engine/ticker-decision";

export const dualWords = (locale: Locale) => locale === "sk" ? {
  companyShort: "Firma", technicalShort: "Technika",
  data: "Údaje o firme", technical: "Technické skóre", coverage: "Dostupnosť údajov", dataCoverage: "Dostupnosť údajov o firme", technicalCoverage: "Dostupnosť technických údajov", macro: "Makroekonomický kontext", overdue: "Neaktuálny údaj", missing: "Údaje chýbajú", lastKnown: "Naposledy overené údaje", verified: "Overené", basis: "Dátum údaja", context: "Staršie údaje slúžia len ako kontext. Do aktuálneho skóre sa nezapočítavajú a nový vstup nepotvrdzujú.",
  policy: "Prvým filtrom sú údaje o firme: potrebných je aspoň 6/10 bodov a údaje musia byť dostupné aspoň pre 8/10 bodov. Bežný vstup vyžaduje aj aspoň 5/10 technických bodov a splnené vstupné kontroly. Potvrdený vstup po poklese môže vyhovieť aj pri nízkom technickom skóre. Ide o vlastné pravidlá produktu odvodené z investičnej príručky. Ich vplyv na výnosy nie je overený.",
  provenance: "Údaje o firme: zrýchlenie rastu tržieb 4 body, EPS alebo výhľad 3, overený katalyzátor 2, akumulácia podľa objemu alebo overené nákupy insiderov 1. Technické skóre: cena nad kĺzavými priemermi 3 body, rastúci trend 3, vyšší objem v dňoch rastu 2, pokles v rastúcom trende 2. Makro má 5 bodov a slúži ako samostatný kontext. Názor AI neprináša žiadne body.",
} : {
  companyShort: "Company", technicalShort: "Technical",
  data: "Company data", technical: "Technical score", coverage: "Evidence coverage", dataCoverage: "Data coverage", technicalCoverage: "Technical coverage", macro: "Macro context", overdue: "Overdue", missing: "Missing evidence", lastKnown: "Last verified findings", verified: "Verified", basis: "Evidence date", context: "Historical context does not count toward the current score or confirm a new entry.",
  policy: "Company data is the first filter: at least 6/10 points and at least 8/10 coverage. Ordinary entry needs at least 5/10 core Technical points and entry checks. A confirmed quality drawdown entry can pass with a weak Technical score. These are product rules derived from the Guide. No claim about returns has been validated for them.",
  provenance: "Data: revenue acceleration 4, EPS or guidance 3, verified catalyst 2, volume accumulation proxy or verified insider buying 1. Technical: above MAs 3, uptrend 3, green-day volume 2, dip in trend 2. Macro 5 points is separate context. AI opinion awards no points.",
};

export function bothConfirmed(scores: DualScore): boolean {
  return scores.data.evidenced >= 8 && scores.technical.evidenced >= 10 && scores.data.earned >= 6 && scores.technical.earned >= 5;
}

export function dualAssessment(locale: Locale, scores: DualScore, drawdown = false, verdict?: Verdict): string {
  if (scores.data.evidenced < 8) return locale === "sk" ? "Údaje nie sú úplné. Pred posúdením firmy skontrolujte, ktoré údaje chýbajú alebo sú neaktuálne." : "Evidence is incomplete. Check which inputs are missing or overdue before judging the company.";
  const confirmed = locale === "sk" ? "Údaje o firme sú potvrdené." : "Company data is confirmed.";
  const unconfirmed = locale === "sk" ? "Vstup nie je potvrdený." : "Entry is not confirmed.";
  if (scores.technical.evidenced < 10) {
    if (drawdown) return locale === "sk" ? "Údaje o firme sú potvrdené. Vstup po poklese nevyžaduje technické skóre." : "Company data is confirmed. The drawdown path does not require the Technical score.";
    const company = verdict === "buy" || scores.data.earned >= 6
      ? confirmed
      : locale === "sk" ? "Údaje o firme nespĺňajú podmienky vstupu." : "Company data does not meet the entry threshold.";
    const technical = locale === "sk" ? `Technické údaje nie sú úplné (${scores.technical.evidenced}/10).` : `Technical evidence is incomplete (${scores.technical.evidenced}/10).`;
    return verdict === "buy" ? `${company} ${technical}` : `${company} ${technical} ${unconfirmed}`;
  }
  if (bothConfirmed(scores) && verdict && verdict !== "buy") return `${confirmed} ${unconfirmed}`;
  if (bothConfirmed(scores)) return locale === "sk" ? "Údaje o firme aj technický vstup sú potvrdené. O vyhodnotení rozhodujú aj vstupné kontroly." : "Company data and technical entry are both confirmed. The verdict also depends on the entry checks.";
  if (scores.data.earned >= 6) return drawdown ? locale === "sk" ? "Údaje o firme sú potvrdené. Pri potvrdenom vstupe po poklese môže byť technické skóre aj nízke." : "Company data is confirmed. A confirmed drawdown entry can pass with a weak Technical score." : locale === "sk" ? "Údaje o firme sú potvrdené, technický vstup je slabý. Vstup po poklese nie je potvrdený." : "Company data is confirmed but technical entry is weak. A drawdown entry is not confirmed.";
  if (scores.technical.earned >= 5) return locale === "sk" ? "Technické skóre je dostatočné, údaje o firme však nie. Podmienky nového vstupu preto nie sú splnené." : "The Technical score is high enough, but company data is not. The conditions for a new entry are not met.";
  return locale === "sk" ? "Údaje o firme ani technické skóre nespĺňajú podmienky vstupu." : "Neither company data nor the Technical score meets the entry thresholds.";
}
