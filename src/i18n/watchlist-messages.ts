import type { Locale } from "./index";

const en = {
  star: "{ticker} in my watchlist",
  full: "The watchlist is full ({max} tickers).",
  filter: "My watchlist",
  empty: "No ticker from your watchlist is in this list. Use the star next to a ticker to add it.",
  storage: "The watchlist is stored only in this browser.",
  saved: "Saved in this browser",
};

const sk: typeof en = {
  star: "{ticker} v mojom zozname sledovaných",
  full: "Zoznam sledovaných je plný (najviac {max} akcií).",
  filter: "Môj zoznam sledovaných",
  empty: "V tomto prehľade nie je žiadna akcia z vášho zoznamu sledovaných. Pridáte ju hviezdičkou pri tickeri.",
  storage: "Zoznam sledovaných je uložený iba v tomto prehliadači.",
  saved: "Uložené v tomto prehliadači",
};

export type WatchlistMessages = typeof en;
const catalog: Record<Locale, WatchlistMessages> = { en, sk };
export function getWatchlistMessages(locale: Locale): WatchlistMessages {
  return catalog[locale];
}
