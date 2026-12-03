import type { Locale } from "./index";

const en = {
  summary: "Tickers by current verdict",
  jump: "Show {count} {unit} in {state}",
  tickerOne: "ticker",
  tickerFew: "tickers",
  tickerMany: "tickers",
  setup: "Trend setup passes",
  drawdown: "Qualified drop with fresh fundamentals and stabilisation",
  watch: "No entry path passes",
  wait: "Held with no new entry path",
  ignore: "No entry path passes",
  broken: "A held thesis is broken",
  insufficient: "No current verdict is available",
};

const sk: typeof en = {
  summary: "Tickery podľa aktuálneho záveru",
  jump: "Zobraziť {count} {unit} v stave {state}",
  tickerOne: "ticker",
  tickerFew: "tickery",
  tickerMany: "tickerov",
  setup: "Trendové nastavenie prešlo",
  drawdown: "Dostatočný pokles, čerstvé fundamenty a stabilizácia",
  watch: "Žiadna vstupná cesta neprešla",
  wait: "Držaná pozícia bez nového vstupu",
  ignore: "Žiadna vstupná cesta neprešla",
  broken: "Téza držanej pozície je porušená",
  insufficient: "Aktuálny záver nie je dostupný",
};

export const getScannerBentoMessages = (locale: Locale) => locale === "sk" ? sk : en;
