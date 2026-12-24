import type { Locale } from "./index";

/**
 * Copy added by the track record, methodology, insiders, portfolio and legal page redesign. Kept apart from messages.ts so parallel
 * page work does not collide. ADR-001: describes records and rules, never tells a reader to act. Figures match the existing
 * methodology worked example (17 of 23 points, 14 of 17 points, 19 point coverage line) and the Slovak text carries the same figures.
 */
const en = {
  contents: "On this page",
  record: {
    methodTitle: "How the record is kept",
    startLabel: "Log started",
    firstSnapshot: "First snapshot",
    snapshotsLabel: "Snapshots",
    signalsLabel: "Signals recorded",
    measuredLabel: "Measured at 20 days",
    tickersLabel: "Tickers per snapshot",
    missesStay: "Misses stay in the record.",
    benchmarkRow: "Benchmark",
    hitRateLabel: "Hit rate at 20 days",
    hitRateNote: "{n} measured",
    jumpLabel: "Sections",
  },
  method: {
    atGlance: "Ruleset at a glance",
    versionLabel: "Ruleset date",
    rulesLabel: "Rules",
    pointsLabel: "Points available",
    stepsLabel: "Status steps",
    record: "See the track record",
    higher: "Higher steps",
    lower: "Lower steps",
    weight: "Weight",
    threshold: "Threshold",
    exampleOne: "17 of 23 points with data met",
    exampleTwo: "14 of 17 points with data met, and 17 is under 19",
    exampleAria: "Worked example {n}",
    stepPoints: "Percentage",
  },
  insiders: {
    filings: "Filings shown",
    companies: "Companies",
    purchases: "Open-market purchases",
    sales: "Open-market sales",
    filterTitle: "Filter",
    tickerLabel: "Ticker",
    apply: "Show",
    reset: "Clear filter",
    allCodes: "All codes",
    codeLabel: "Form 4 code",
    tableNote: "Newest first. Each row links to the filing on SEC.gov.",
    noMatch: "No filings match this filter.",
  },
  portfolio: {
    positions: "Positions",
    largest: "Largest position",
    topThree: "Top three together",
    holdingsNote: "Share of the portfolio by position.",
  },
};

const sk: typeof en = {
  contents: "Na tejto stránke",
  record: {
    methodTitle: "Ako vedieme záznamy",
    startLabel: "Záznamy od",
    firstSnapshot: "Prvý záznam",
    snapshotsLabel: "Počet záznamov",
    signalsLabel: "Zaznamenané signály",
    measuredLabel: "Vyhodnotené po 20 dňoch",
    tickersLabel: "Počet akcií v zázname",
    missesStay: "Neúspešné signály zostávajú v histórii.",
    benchmarkRow: "Porovnávací index",
    hitRateLabel: "Úspešnosť po 20 dňoch",
    hitRateNote: "vyhodnotené signály: {n}",
    jumpLabel: "Sekcie",
  },
  method: {
    atGlance: "Pravidlá v skratke",
    versionLabel: "Dátum pravidiel",
    rulesLabel: "Pravidlá",
    pointsLabel: "Najvyšší počet bodov",
    stepsLabel: "Stupne stavu",
    record: "Pozrieť históriu výsledkov",
    higher: "Vyššie stupne",
    lower: "Nižšie stupne",
    weight: "Váha",
    threshold: "Prahová hodnota",
    exampleOne: "Získaných 17 z 23 hodnotených bodov",
    exampleTwo: "Získaných 14 zo 17 hodnotených bodov, pričom 17 je menej ako 19",
    exampleAria: "Príklad výpočtu {n}",
    stepPoints: "Percento",
  },
  insiders: {
    filings: "Zobrazené hlásenia",
    companies: "Firmy",
    purchases: "Nákupy na voľnom trhu",
    sales: "Predaje na voľnom trhu",
    filterTitle: "Filter",
    tickerLabel: "Ticker",
    apply: "Zobraziť",
    reset: "Zrušiť filter",
    allCodes: "Všetky kódy",
    codeLabel: "Kód transakcie Form 4",
    tableNote: "Od najnovších. Každý riadok odkazuje na hlásenie na SEC.gov.",
    noMatch: "Filtru nezodpovedá žiadne hlásenie.",
  },
  portfolio: {
    positions: "Pozície",
    largest: "Najväčšia pozícia",
    topThree: "Tri najväčšie pozície spolu",
    holdingsNote: "Podiel jednotlivých pozícií na portfóliu.",
  },
};


export type RecordPagesMessages = typeof en;
const recordPagesMessages: Record<Locale, RecordPagesMessages> = { en, sk };

export function getRecordPagesMessages(locale: Locale): RecordPagesMessages {
  return recordPagesMessages[locale];
}
