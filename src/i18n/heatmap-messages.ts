import type { Locale } from "./index";

/** Copy for the sector heat map. Kept apart from messages.ts so parallel branches do not collide. */
const en = {
  navLabel: "Sector map",
  metaTitle: "Sector map",
  metaDescription: "Tracked tickers grouped by sector, coloured by 1-month or 3-month price change or by the share of published rules met. Informational screening only.",
  title: "Sector map",
  lede: "Tracked tickers grouped by sector. Each tile shows its value as text and as a colour. Informational screening only.",
  metricLabel: "Colour by",
  metrics: { "1m": "1-month price change", "3m": "3-month price change", rules: "Share of rules met" },
  average: "Sector average",
  sortLabel: "Sort tickers",
  sortValue: "By value",
  sortAlpha: "Alphabetical",
  tickers: "{n} of {total} tickers with data",
  noValue: "No data",
  empty: "No tracked tickers yet.",
  sectorEmpty: "No data for this sector",
  legendTitle: "How to read the colours",
  legendPrice: "Blue tiles show gains. Orange tiles show mild losses, shifting to red for larger losses. Stronger colour means a larger move. Arrows and signed percentages show direction; grey means close to flat or no data.",
  legendRules: "Darker blue means a larger share of the rules with data are met. The percentage is written on every tile. Grey means no data.",
  note1m: "Change in closing price over the last 21 trading sessions.",
  note3m: "Change in closing price over the last 63 trading sessions.",
  noteRules: "Rules met out of the rules that had data for the ticker on its last score date.",
  scope: "Only tickers in the tracked universe appear. Prices come from the same daily series as the stock screen.",
  asOf: "Scores as of {date}",
  scale: { down: "Down", up: "Up", flat: "Near flat", none: "No data", low: "Fewer rules met", high: "More rules met" },
  treemapRevenue: {
    mapLabel: "Sector map by annual revenue. {n} tickers in {sectors} sectors.",
    legend: "Colour shows the rule state. Area shows the latest annual revenue in USD, as reported in SEC filings.",
    missing: "Tickers with no reported annual revenue, drawn at the median size: {n}.",
    tile: "{ticker}, {name}: {state}, annual revenue {revenue} USD",
    tileMissing: "{ticker}, {name}: {state}, no annual revenue reported",
    tableLabel: "Tickers by sector, rule state and annual revenue",
    column: "Annual revenue (USD)",
  },
};

const sk: typeof en = {
  navLabel: "Heatmapa",
  metaTitle: "Heatmapa",
  metaDescription: "Hodnotené akcie podľa sektorov, farebne odlíšené podľa zmeny ceny za 1 alebo 3 mesiace alebo podľa podielu splnených pravidiel. Iba informačný prehľad.",
  title: "Heatmapa",
  lede: "Hodnotené akcie rozdelené podľa sektorov. Každá dlaždica ukazuje hodnotu číslom aj farbou. Iba informačný prehľad.",
  metricLabel: "Farba podľa",
  metrics: { "1m": "Zmena ceny za 1 mesiac", "3m": "Zmena ceny za 3 mesiace", rules: "Podiel splnených pravidiel" },
  average: "Priemer sektora",
  sortLabel: "Zoradiť akcie",
  sortValue: "Podľa hodnoty",
  sortAlpha: "Podľa abecedy",
  tickers: "Akcie s údajmi: {n} z {total}",
  noValue: "Bez údajov",
  empty: "Zatiaľ nie sú k dispozícii žiadne hodnotené akcie.",
  sectorEmpty: "Pre tento sektor nemáme údaje",
  legendTitle: "Ako čítať farby",
  legendPrice: "Modrá znamená rast ceny. Oranžová znamená mierny pokles a pri väčšom poklese prechádza do červenej. Čím sýtejšia farba, tým väčší pohyb. Smer ukazujú aj šípky a percentá so znamienkom. Sivá znamená takmer nulovú zmenu alebo chýbajúce údaje.",
  legendRules: "Čím tmavšia modrá, tým väčší podiel pravidiel s údajmi akcia spĺňa. Percento je uvedené na každej dlaždici. Sivá znamená, že údaje chýbajú.",
  note1m: "Zmena záverečnej ceny za posledných 21 obchodných dní.",
  note3m: "Zmena záverečnej ceny za posledných 63 obchodných dní.",
  noteRules: "Podiel splnených pravidiel z tých, pre ktoré mala akcia údaje v deň posledného skóre.",
  scope: "Zobrazujú sa len hodnotené akcie. Ceny pochádzajú z rovnakých denných údajov ako prehľad akcií.",
  asOf: "Skóre k {date}",
  scale: { down: "Pokles", up: "Rast", flat: "Takmer bez zmeny", none: "Bez údajov", low: "Menej splnených pravidiel", high: "Viac splnených pravidiel" },
  treemapRevenue: {
    mapLabel: "Heatmapa sektorov podľa ročných tržieb. Počet akcií: {n}, počet sektorov: {sectors}.",
    legend: "Farba ukazuje stav podľa pravidiel, veľkosť dlaždice posledné ročné tržby v USD podľa hlásení pre SEC.",
    missing: "Akcie bez vykázaných ročných tržieb, zobrazené vo veľkosti mediánu: {n}.",
    tile: "{ticker}, {name}: {state}, ročné tržby {revenue} USD",
    tileMissing: "{ticker}, {name}: {state}, ročné tržby nie sú vykázané",
    tableLabel: "Akcie podľa sektora, stavu pravidiel a ročných tržieb",
    column: "Ročné tržby (USD)",
  },
};

export type HeatmapMessages = typeof en;
const catalog: Record<Locale, HeatmapMessages> = { en, sk };
export function getHeatmapMessages(locale: Locale): HeatmapMessages {
  return catalog[locale];
}
