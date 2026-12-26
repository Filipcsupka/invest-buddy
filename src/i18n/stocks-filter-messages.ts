import type { Locale } from "./index";

const en = {
  more: "More filters",
  moreActive: "More filters ({n} on)",
  defaultSort: "Default",
  verdict: "Verdict",
  checks: "Show all checks for {ticker}",
  watchlist: "My watchlist on this page",
  watchlistEmpty: "No ticker from your watchlist is on this page. Use the star next to a ticker to add it.",
};

const sk: typeof en = {
  more: "Ďalšie filtre",
  moreActive: "Ďalšie filtre (zapnuté: {n})",
  defaultSort: "Predvolené",
  verdict: "Vyhodnotenie",
  checks: "Zobraziť všetky kontroly pre {ticker}",
  watchlist: "Môj zoznam sledovaných na tejto strane",
  watchlistEmpty: "Na tejto strane nie je žiadna akcia z vášho zoznamu sledovaných. Pridáte ju hviezdičkou pri tickeri.",
};

export type StocksFilterMessages = typeof en;
const catalog: Record<Locale, StocksFilterMessages> = { en, sk };
export const getStocksFilterMessages = (locale: Locale): StocksFilterMessages => catalog[locale];
