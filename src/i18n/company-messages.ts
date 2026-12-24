import type { Locale } from "./index";

/**
 * Copy added by the company page redesign. Kept apart from messages.ts so parallel page work does not collide.
 * ADR-001: describes rules and data only, no instruction to act on a security.
 */
const en = {
  rulesLede: "Each row shows what the rule needs, the value it found and the points it adds. A rule without data adds nothing and is not counted as a miss.",
  rejectionLede: "Any one of these sets the status to Criteria broken, whatever the percentage.",
  checkColumns: { check: "Check", triggers: "Triggers when", value: "Value", result: "Result" },
  rejectionTable: "Rejection checks for {ticker}",
  rulesTable: "Rules for {ticker}",
  dataStatusTitle: "Data behind this page",
  zoneTag: "Dip zone",
  tabsLabel: "Sections of this page",
  tabs: { overview: "Overview", rules: "Rules", flags: "Flags", evidence: "Evidence", history: "History" },
  railLabel: "Summary, facts and sources",
  factsTitle: "Key facts",
  sourcesTitle: "Sources",
  paidNote: {
    "score-history": "Admin view: history beyond {days} is in the paid tier",
    "idea-card": "Admin view: the idea card is in the paid tier",
  },
};

export type CompanyMessages = typeof en;

const sk: CompanyMessages = {
  rulesLede: "Pri každom pravidle vidíte jeho podmienku, zistenú hodnotu a počet získaných bodov. Pravidlo bez údajov neprináša žiadne body, ale nepočíta sa ako nesplnené.",
  rejectionLede: "Stačí, aby platila jediná z týchto podmienok, a akcia prejde do stavu „Kritériá porušené“ bez ohľadu na percento.",
  checkColumns: { check: "Kontrola", triggers: "Kedy platí", value: "Hodnota", result: "Výsledok" },
  rejectionTable: "Vylučujúce kontroly pre {ticker}",
  rulesTable: "Pravidlá pre {ticker}",
  dataStatusTitle: "Údaje, z ktorých stránka vychádza",
  zoneTag: "Pásmo poklesu",
  tabsLabel: "Sekcie tejto stránky",
  tabs: { overview: "Prehľad", rules: "Pravidlá", flags: "Upozornenia", evidence: "Podklady", history: "História" },
  railLabel: "Zhrnutie, kľúčové údaje a zdroje",
  factsTitle: "Kľúčové údaje",
  sourcesTitle: "Zdroje",
  paidNote: {
    "score-history": "Zobrazenie pre vlastníka: história staršia ako {days} je v platenom pláne",
    "idea-card": "Zobrazenie pre vlastníka: karta nápadu je v platenom pláne",
  },
};

const catalog: Record<Locale, CompanyMessages> = { en, sk };
export const getCompanyMessages = (locale: Locale): CompanyMessages => catalog[locale];
