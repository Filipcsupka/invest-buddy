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
  summary: "Akcie podľa aktuálneho vyhodnotenia",
  jump: "Zobraziť {count} {unit} v stave „{state}“",
  tickerOne: "akciu",
  tickerFew: "akcie",
  tickerMany: "akcií",
  setup: "Splnené podmienky vstupu v trende",
  drawdown: "Dosiahnutá hranica poklesu, aktuálne fundamenty a stabilizácia ceny",
  watch: "Podmienky vstupu nie sú splnené",
  wait: "Akcia v portfóliu, podmienky nového vstupu nie sú splnené",
  ignore: "Podmienky vstupu nie sú splnené",
  broken: "Investičná téza pri akcii v portfóliu neplatí",
  insufficient: "Aktuálne vyhodnotenie nie je k dispozícii",
};

export const getScannerBentoMessages = (locale: Locale) => locale === "sk" ? sk : en;
