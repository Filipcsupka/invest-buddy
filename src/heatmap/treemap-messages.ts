import type { Locale } from "@/i18n";

const en = {
  title: "Rule state by sector",
  mapLabel: "Sector map by market cap. {n} tickers in {sectors} sectors.",
  legend: "Colour shows the rule state. Area shows market cap in USD.",
  tile: "{ticker}, {name}: {state}, market cap {cap} USD",
  table: "Show the map as a table",
  tableLabel: "Tickers by sector, rule state and market cap",
  columns: { ticker: "Ticker", name: "Company", sector: "Sector", state: "Rule state", marketCap: "Market cap (USD)" },
  noMarketCap: "No data",
  unsized: "Without a market cap, listed only in the table: {n}.",
  empty: "No tracked ticker has a stored market cap.",
  equal: {
    mapLabel: "Sector map with equal tiles. {n} tickers in {sectors} sectors.",
    legend: "Colour shows the rule state. Every ticker has the same area, so a larger sector has more tickers.",
    tile: "{ticker}, {name}, state: {state}",
    tableLabel: "Tickers by sector and rule state",
  },
};

const sk: typeof en = {
  title: "Stav pravidiel podľa sektora",
  mapLabel: "Heatmapa sektorov podľa trhovej kapitalizácie. Počet akcií: {n}, počet sektorov: {sectors}.",
  legend: "Farba ukazuje stav pravidiel. Plocha ukazuje trhovú kapitalizáciu v USD.",
  tile: "{ticker}, {name}: {state}, trhová kapitalizácia {cap} USD",
  table: "Zobraziť heatmapu ako tabuľku",
  tableLabel: "Akcie podľa sektora, stavu pravidiel a trhovej kapitalizácie",
  columns: { ticker: "Ticker", name: "Firma", sector: "Sektor", state: "Stav pravidiel", marketCap: "Trhová kapitalizácia (USD)" },
  noMarketCap: "Bez údajov",
  unsized: "Bez trhovej kapitalizácie, uvedené iba v tabuľke: {n}.",
  empty: "Žiadna hodnotená akcia nemá uloženú trhovú kapitalizáciu.",
  equal: {
    mapLabel: "Heatmapa sektorov s rovnakými dlaždicami. Počet akcií: {n}, počet sektorov: {sectors}.",
    legend: "Farba ukazuje stav pravidiel. Každá akcia má rovnakú plochu, väčší sektor má teda viac akcií.",
    tile: "{ticker}, {name}, stav: {state}",
    tableLabel: "Akcie podľa sektora a stavu pravidiel",
  },
};

export type TreemapMessages = typeof en;
const catalog: Record<Locale, TreemapMessages> = { en, sk };
export function getTreemapMessages(locale: Locale): TreemapMessages {
  return catalog[locale];
}
