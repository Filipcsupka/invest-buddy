import type { Locale } from "./index";

const en = {
  label: "Sections of this page",
  tabs: { overview: "Overview", rules: "Rules", chart: "Chart", history: "History", filings: "Filings", sources: "Sources" },
  filingsTitle: "Insider filings",
  filingsLede: "Form 4 transactions reported to the SEC for this company, newest first. The rows show what was reported, not why.",
};

const sk: typeof en = {
  label: "Sekcie tejto stránky",
  tabs: { overview: "Prehľad", rules: "Pravidlá", chart: "Graf", history: "História", filings: "Hlásenia", sources: "Zdroje" },
  filingsTitle: "Obchody insiderov",
  filingsLede: "Transakcie z hlásení Form 4 tejto firmy pre SEC, od najnovších. Riadky ukazujú, čo bolo nahlásené, nie dôvod.",
};

export type CompanyTabsMessages = typeof en;
const catalog: Record<Locale, CompanyTabsMessages> = { en, sk };
export const getCompanyTabsMessages = (locale: Locale): CompanyTabsMessages => catalog[locale];
