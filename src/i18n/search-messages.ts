import type { Locale } from "./index";

const en = {
  trigger: "Search",
  open: "Search tickers and pages",
  title: "Search",
  inputLabel: "Ticker, company or page",
  placeholder: "Ticker, company or page",
  results: "Search results",
  tickers: "Tickers",
  pages: "Pages",
  hint: "Type a ticker or a company name.",
  empty: "Nothing found for \"{query}\".",
  count: "Results: {n}",
  keys: "Arrow keys to move, Enter to open, Esc to close",
  close: "Close search",
};

const sk: typeof en = {
  trigger: "Hľadať",
  open: "Hľadať tickery a stránky",
  title: "Hľadanie",
  inputLabel: "Ticker, firma alebo stránka",
  placeholder: "Ticker, firma alebo stránka",
  results: "Výsledky hľadania",
  tickers: "Tickery",
  pages: "Stránky",
  hint: "Napíšte ticker alebo názov firmy.",
  empty: "Pre „{query}“ sa nič nenašlo.",
  count: "Počet výsledkov: {n}",
  keys: "Šípky na výber, Enter na otvorenie, Esc na zatvorenie",
  close: "Zavrieť hľadanie",
};

export type SearchMessages = typeof en;
const catalog: Record<Locale, SearchMessages> = { en, sk };
export function getSearchMessages(locale: Locale): SearchMessages {
  return catalog[locale];
}
