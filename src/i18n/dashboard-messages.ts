import type { Locale } from "@/i18n";

const copy = {
  en: {
    classesLabel: "Portfolio by asset class",
    classesNote: "Asset class as reported in the broker statement.",
    share: "Share of portfolio",
    costReturn: "Return against cost (past, not a forecast)",
    positions: "Positions",
    noValue: "No data",
    noEtf: "No ETF held",
    holdingsNote: "The {n} largest of {total} positions by weight.",
    etfStripLabel: "Rating band changes, {date}",
    etfStripEmpty: "No rating band changed among the 50 highest rated funds in the latest run.",
    etfStripHistory: "Not enough rating history to compare yet. Band changes appear after the second rating run.",
    etfTopTitle: "Highest ETF ratings",
    etfTopNote: "The {n} highest rated funds in the latest run. A rating is the share of rule points met among points with data, not a forecast.",
    etfTile: "{name}, {band}, {score}",
  },
  sk: {
    classesLabel: "Portfólio podľa triedy aktív",
    classesNote: "Trieda aktív podľa výpisu brokera.",
    share: "Podiel na portfóliu",
    costReturn: "Výnos voči nákupnej cene (minulosť, nie prognóza)",
    positions: "Pozície",
    noValue: "Bez údajov",
    noEtf: "Žiadne ETF v portfóliu",
    holdingsNote: "{n} najväčších z {total} pozícií podľa váhy.",
    etfStripLabel: "Zmeny pásiem hodnotenia, {date}",
    etfStripEmpty: "V poslednom behu sa medzi 50 najvyššie hodnotenými fondmi nezmenilo žiadne pásmo.",
    etfStripHistory: "Na porovnanie zatiaľ nie je dosť histórie hodnotení. Zmeny pásiem sa zobrazia po druhom behu hodnotenia.",
    etfTopTitle: "Najvyššie hodnotenia ETF",
    etfTopNote: "{n} najvyššie hodnotených fondov v poslednom behu. Hodnotenie je podiel splnených bodov pravidiel z bodov s údajmi, nie predpoveď.",
    etfTile: "{name}, {band}, {score}",
  },
} as const;

export const dashboardCopy = (locale: Locale) => copy[locale];
