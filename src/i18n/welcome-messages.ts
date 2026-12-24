import type { Locale } from "./index";

/**
 * Copy for the Welcome page (`/{locale}`). Wording follows ADR-001 and docs/wording-gate.md: describe the rules, never tell a reader what
 * to do with a security, no urgency, no return claims, no customer counts. Every figure on the page is SAMPLE data from invented
 * companies (src/components/welcome/sample-data.ts). Slovak text needs the native review (W23).
 */
const en = {
  hero: {
    title: "See how every score is built.",
    lede: "One published rule set, applied the same way to every stock and shown to every visitor. Each score lists the rules it met, the rules it missed and the data behind them.",
    primary: "Create free account",
    secondary: "Read the method",
    signedIn: "Open the dashboard",
    notes: ["Free account", "Every rule published", "Misses stay in the record"],
    boardTitle: "Sample scoreboard",
    boardStamp: "Sample data, not live scores",
    boardNote: "Seven invented companies, scored by the real engine on generated data.",
    rowSample: "Sample",
  },
  build: {
    title: "How the two scores are built",
    lede: "Ten published rules in three groups. Each one reads stored data and answers yes, no or no data. Company data and the Technical score each go up to 10 points. Macro context is shown next to them, up to 5 points.",
    specimen: "{name} ({ticker}), invented company",
    points: { one: "{n} point", few: "{n} points", many: "{n} points", other: "{n} points" },
    context: "Context, outside the two scores",
    thresholds: "Conditions met needs at least 6/10 on Company data, at least 5/10 on the Technical score and the entry checks. A confirmed drawdown entry can pass with a weak Technical score.",
    pass: "Met",
    fail: "Missed",
    none: "No data",
    result: "{ticker} scores {data}/10 on Company data and {technical}/10 on the Technical score, so this sample shows {state}. The missed rules stay on the page. Live pages also apply the entry checks.",
    method: "Read every threshold",
  },
  areas: { items: { stocks: { title: "Stocks" } } },
  tiers: {
    freeTitle: "Free",
    freePrice: "No card needed",
    free: ["The method, with every rule and threshold", "Dates of US data releases and Fed decisions on the dashboard", "Saved preferences in your account", "Index and economy views, once the data licence allows"],
    plusStatus: "Opens when the data licence and billing are ready.",
  },
  sticky: "Create free account",
};

export type WelcomeMessages = typeof en;

const sk: WelcomeMessages = {
  hero: {
    title: "Pozrite sa, ako vzniká každé skóre",
    lede: "Zverejnené pravidlá platia pre každú akciu rovnako a vidí ich každý návštevník. Pri každej akcii zistíte, ktoré pravidlá spĺňa, ktoré nie a z akých údajov skóre vychádza.",
    primary: "Vytvoriť bezplatný účet",
    secondary: "Prečítať metodiku",
    signedIn: "Otvoriť prehľad",
    notes: ["Bezplatný účet", "Všetky pravidlá sú zverejnené", "Neúspechy nemažeme"],
    boardTitle: "Ukážkové skóre",
    boardStamp: "Ukážkové údaje, nie skutočné skóre",
    boardNote: "Sedem vymyslených firiem. Ich skóre počítame podľa zverejnených pravidiel z fiktívnych údajov.",
    rowSample: "Ukážka",
  },
  build: {
    title: "Ako vznikajú dve skóre",
    lede: "Desať zverejnených pravidiel v troch skupinách. Každé pravidlo je splnené, nesplnené alebo bez údajov. Údaje o firme a Technické skóre majú každé najviac 10 bodov. Makro kontext sa zobrazuje vedľa nich, najviac 5 bodov.",
    specimen: "{name} ({ticker}), vymyslená firma",
    points: { one: "{n} bod", few: "{n} body", many: "{n} bodu", other: "{n} bodov" },
    context: "Kontext, mimo dvoch skóre",
    thresholds: "Stav „Podmienky splnené“ potrebuje aspoň 6/10 za Údaje o firme, aspoň 5/10 za Technické skóre a vstupné kontroly. Potvrdený vstup po poklese môže prejsť aj pri slabom technickom skóre.",
    pass: "Splnené",
    fail: "Nesplnené",
    none: "Bez údajov",
    result: "{ticker} má {data}/10 za Údaje o firme a {technical}/10 za Technické skóre, preto táto ukážka ukazuje stav „{state}“. Na stránke vidíte aj nesplnené pravidlá. Stránky so skutočnými údajmi uplatňujú aj vstupné kontroly.",
    method: "Pozrieť všetky prahové hodnoty",
  },
  areas: { items: { stocks: { title: "Akcie" } } },
  tiers: {
    freeTitle: "Zadarmo",
    freePrice: "Bez platobnej karty",
    free: ["Metodika so všetkými pravidlami a prahovými hodnotami", "Termíny zverejnenia amerických údajov a rozhodnutí Fedu na stránke Prehľad", "Uložené nastavenia vo vašom účte", "Indexy a stránka Ekonomika, keď to umožní licencia na údaje"],
    plusStatus: "Spustíme, keď budeme mať licenciu na údaje a pripravené platby.",
  },
  sticky: "Vytvoriť bezplatný účet",
};

const dictionaries: Record<Locale, WelcomeMessages> = { en, sk };

export function getWelcomeMessages(locale: Locale): WelcomeMessages {
  return dictionaries[locale];
}
