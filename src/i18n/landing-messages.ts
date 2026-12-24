import type { Locale } from "./index";

/**
 * Copy for the landing page sections added by the redesign. The headline, the build and status explanations and the record text stay in
 * messages.ts (`home`), and the waitlist copy in launch-messages.ts. No price, no return claim, no urgency (ADR-001, docs/wording-gate.md).
 * Slovak text needs the native review (W23).
 */
const en = {
  specimen: {
    title: "Rule by rule, {ticker}",
    sampleNote: "Sample ticker. Every figure on this sheet is sample data.",
    liveNote: "Today's first ticker, read from the same rules as every other.",
    session: "Session",
    sector: "Sector",
    scoreNote: "{known} of {total} core rules had data",
  },
  weights: {
    groupPoints: "{points} points",
    coreTag: "Core",
    bonusTag: "Bonus",
    methodLink: "Read every threshold",
    rulesCount: "{n} rules",
  },
  states: {
    count: "{n} today",
    countLabel: "Tickers in this state today",
    link: "How the status works",
  },
  hero: {
    boardTitle: "Highest scores today",
    boardSample: "Highest scores in the sample",
    colScore: "Score",
    all: "See all {n} tickers",
    noteFree: "Free to read in the beta",
    noteRules: "Every rule shown",
    noteMisses: "Misses stay in the record",
  },
  steps: {
    label: "Step {n}",
    one: { title: "Collect the data", body: "Prices, fundamentals, insider filings and macro flags are stored for each ticker with the date they were read." },
    two: { title: "Check {n} published rules", body: "Each rule is a yes, a no or no data. No data stays out of the percentage and is not counted as a miss." },
    three: { title: "Read one status", body: "The points with data become a percentage, and the percentage maps to one of six states." },
    more: "{n} more rules",
    noData: "No data",
  },
  working: {
    title: "Every score shows its working",
    body: "Open a ticker and see each rule, the value it read and the points it earned. Where data is missing, the page says so.",
  },
  tiers: {
    title: "What is free and what would be paid",
    lede: "Nothing is for sale in the beta. This is the split we plan to keep.",
    freeHeading: "Free",
    paidHeading: "Paid, planned",
    free: [
      "Every ticker, with its status, score and rules",
      "The method, with each threshold written out",
      "The whole track record, misses included",
      "The daily state changes on Telegram",
    ],
    paidNote: "More history, finer filters and personal tools. The rules and the scores do not change.",
    lockTitle: "Example of a paid section",
    link: "See the full comparison",
  },
  proof: {
    title: "Built for Slovak and Czech investors",
    lede: "The whole site reads in Slovak and in English, with the same rules and the same numbers. Decimals and dates follow the language.",
    languageEn: "English",
    languageSk: "Slovak",
    ruleCaption: "The same rule, in both languages",
  },
  close: {
    title: "Read a score with its working",
    body: "Open any ticker and see which rules it met, which it missed and the data each one read.",
  },
};

export type LandingMessages = typeof en;

const sk: LandingMessages = {
  specimen: {
    title: "Pravidlo po pravidle: {ticker}",
    sampleNote: "Ukážková akcia. Všetky čísla na tejto karte sú ukážkové.",
    liveNote: "Prvá z dnes hodnotených akcií. Platia pre ňu rovnaké pravidlá ako pre všetky ostatné.",
    session: "Obchodný deň",
    sector: "Sektor",
    scoreNote: "Údaje pre {known} z {total} základných pravidiel",
  },
  weights: {
    groupPoints: "{points} bodov",
    coreTag: "Základné",
    bonusTag: "Bonus",
    methodLink: "Pozrieť všetky prahové hodnoty",
    rulesCount: "Počet pravidiel: {n}",
  },
  states: {
    count: "Dnes: {n}",
    countLabel: "Počet akcií, ktoré sú dnes v tomto stave",
    link: "Ako sa určuje stav",
  },
  hero: {
    boardTitle: "Najvyššie skóre dnes",
    boardSample: "Najvyššie skóre v ukážke",
    colScore: "Skóre",
    all: "Zobraziť všetky akcie ({n})",
    noteFree: "Počas bety zadarmo",
    noteRules: "Vidíte každé pravidlo",
    noteMisses: "Neúspešné signály nemažeme",
  },
  steps: {
    label: "Krok {n}",
    one: { title: "Zozbierame údaje", body: "Pri každej akcii evidujeme ceny, fundamenty, obchody insiderov a výsledky makroekonomických kontrol aj s dátumom, keď sme ich zistili." },
    two: { title: "Overíme {n} zverejnených pravidiel", body: "Každé pravidlo je splnené, nesplnené alebo bez údajov. Pravidlo bez údajov sa do percenta nezapočíta a nepovažuje sa za nesplnené." },
    three: { title: "Výsledkom je jeden stav", body: "Z bodov, pre ktoré máme údaje, vypočítame percento a to určí jeden zo šiestich stavov." },
    more: "Ďalšie pravidlá: {n}",
    noData: "Bez údajov",
  },
  working: {
    title: "Pri každom skóre vidíte, ako vzniklo",
    body: "Otvorte si akciu a uvidíte každé pravidlo, zistenú hodnotu aj získané body. Ak niektorý údaj chýba, stránka to uvedie.",
  },
  tiers: {
    title: "Čo je zadarmo a čo má byť platené",
    lede: "Počas bety nič nepredávame. Toto rozdelenie plánujeme zachovať.",
    freeHeading: "Zadarmo",
    paidHeading: "Platené (plánujeme)",
    free: [
      "Všetky akcie so stavom, skóre a pravidlami",
      "Metodika so všetkými prahovými hodnotami",
      "Celá história výsledkov vrátane neúspešných signálov",
      "Denné zmeny stavu na Telegrame",
    ],
    paidNote: "Dlhšia história, podrobnejšie filtre a osobné nástroje. Pravidlá ani skóre sa nemenia.",
    lockTitle: "Ukážka platenej časti",
    link: "Zobraziť celé porovnanie",
  },
  proof: {
    title: "Pre slovenských a českých investorov",
    lede: "Celý web je v slovenčine aj angličtine, s rovnakými pravidlami a rovnakými číslami. Zápis desatinných čísel a dátumov sa riadi zvoleným jazykom.",
    languageEn: "Angličtina",
    languageSk: "Slovenčina",
    ruleCaption: "To isté pravidlo v oboch jazykoch",
  },
  close: {
    title: "Pozrite sa, ako skóre vzniklo",
    body: "Otvorte si ľubovoľnú akciu a pozrite sa, ktoré pravidlá spĺňa, ktoré nie a z akých údajov každé z nich vychádza.",
  },
};

const catalog: Record<Locale, LandingMessages> = { en, sk };
export const getLandingMessages = (locale: Locale): LandingMessages => catalog[locale];
