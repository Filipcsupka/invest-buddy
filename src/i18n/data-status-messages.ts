import type { Locale } from "./index";

/** Copy for the data status block. Kept apart from messages.ts so parallel branches do not collide. */
const en = {
  title: "Data status",
  note: "Newest stored date for each dataset behind this page. Informational only.",
  datasets: {
    prices: { label: "Prices", source: "End-of-day price feed" },
    fundamentals: { label: "Fundamentals", source: "SEC EDGAR financial statement data" },
    filings: { label: "Filings and 8-K", source: "SEC EDGAR" },
    insider: { label: "Insider Form 4", source: "SEC EDGAR" },
    macro: { label: "Macro series", source: "US government data series" },
    news: { label: "News", source: "News feeds" },
  },
  state: { current: "current", stale: "stale", none: "no data" },
  updated: "Updated {date}",
  coverageLabel: "Data coverage",
  coverage: "{known} of {total} core rules have data",
  coveragePoints: "{points} of {max} core points have data. Minimum needed: {guard}.",
  level: { full: "Full", partial: "Partial", limited: "Limited", none: "None" },
  limitedNote: "Data covers less than {percent}% of the points, so the score is marked as incomplete data.",
  noScore: "No score yet, so there is no rule coverage to show.",
};

const sk: typeof en = {
  title: "Stav údajov",
  note: "Dátum najnovších údajov, z ktorých táto stránka vychádza. Len na informáciu.",
  datasets: {
    prices: { label: "Ceny", source: "Denné záverečné ceny" },
    fundamentals: { label: "Fundamenty", source: "Finančné výkazy zo SEC EDGAR" },
    filings: { label: "Hlásenia a 8-K", source: "SEC EDGAR" },
    insider: { label: "Obchody insiderov (Form 4)", source: "SEC EDGAR" },
    macro: { label: "Makroekonomické údaje", source: "Štatistiky amerických vládnych úradov" },
    news: { label: "Správy", source: "Spravodajské zdroje" },
  },
  state: { current: "aktuálne", stale: "neaktuálne", none: "bez údajov" },
  updated: "Aktualizované {date}",
  coverageLabel: "Dostupnosť údajov",
  coverage: "Údaje pre {known} z {total} základných pravidiel",
  coveragePoints: "Údaje sú dostupné pre {points} z {max} základných bodov. Potrebné minimum: {guard}.",
  level: { full: "Úplná", partial: "Čiastočná", limited: "Obmedzená", none: "Žiadna" },
  limitedNote: "Údaje sú dostupné pre menej ako {percent} % bodov, preto má skóre označenie „Neúplné údaje“.",
  noScore: "Akcia zatiaľ nemá skóre, preto dostupnosť údajov nezobrazujeme.",
};

export type DataStatusMessages = typeof en;
const catalog: Record<Locale, DataStatusMessages> = { en, sk };
export function getDataStatusMessages(locale: Locale): DataStatusMessages {
  return catalog[locale];
}
