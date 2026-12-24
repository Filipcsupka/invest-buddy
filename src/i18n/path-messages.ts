import type { Locale } from "./index";

/**
 * Copy for the three investor paths on the dashboard and the pricing page. No digits: prices come from
 * src/app/[locale]/pricing/plans.ts and arrive as {price}. Wording follows ADR-001 and docs/wording-gate.md: a path describes what
 * the viewer can see, never what to do with a security, and promises no result. "Active investor" and "Passive investor" describe how
 * a person invests; we never call anyone a trader. Slovak text needs the native review (W23).
 */
type PathCopy = { name: string; plan: string; body: string; action: string; items: string[] };

const en = {
  title: "Choose your path",
  lede: "Three ways to use the screen, depending on how you invest. Every path uses the same published rules, and none of them is personal advice.",
  yourPlan: "Your plan",
  included: "Included in your plan",
  lockedNote: "Not in your plan",
  seePlan: "See the plan",
  free: "Free",
  perMonth: "{price} a month",
  perYear: "or {price} a year",
  vat: "VAT included. Paid plans are not open yet and nothing is charged.",
  row: { title: "Plans", action: "Compare the plans" },
  paths: {
    active: {
      name: "Active investor",
      plan: "Plus",
      body: "For investors who choose individual stocks. Everything in Passive, plus the stock screen.",
      action: "Open stocks",
      items: ["Stock scores with every rule", "Stock screen and shortlist", "Company pages", "ETF and market views from Passive"],
    },
    passive: {
      name: "Passive investor",
      plan: "Passive",
      body: "For investors who hold funds. ETF ratings and fund pages, with the market context around them.",
      action: "Open ETFs",
      items: ["ETF ratings with every rule", "Fund pages", "Indices and the economy page", "Earnings and macro calendar"],
    },
    overview: {
      name: "Market overview",
      plan: "Free",
      body: "A free account. The method and the dates of US data releases and Fed decisions on the dashboard are open; indices, the economy page and the Calendar page join once the data licence allows, and until then they are part of Passive.",
      action: "Read the method",
      items: ["The method, with every rule and threshold", "Dates of US data releases and Fed decisions on the dashboard", "Index and economy views, once the data licence allows"],
    },
  } satisfies Record<"active" | "passive" | "overview", PathCopy>,
  overviewLicensed: {
    body: "A free account with the market context: indices, the economy page, the calendar and the method.",
    action: "Open the market overview",
    items: ["The method, with every rule and threshold", "Indices and the economy page", "Earnings and macro calendar"],
  },
};

export type PathMessages = typeof en;

const sk: PathMessages = {
  title: "Vyberte si plán podľa toho, ako investujete",
  lede: "InvestBuddy môžete používať tromi spôsobmi. Všetky vychádzajú z rovnakých zverejnených pravidiel a žiadny z nich nie je osobným poradenstvom.",
  yourPlan: "Váš plán",
  included: "Súčasť vášho plánu",
  lockedNote: "Nie je vo vašom pláne",
  seePlan: "Zobraziť plán",
  free: "Zadarmo",
  perMonth: "{price} mesačne",
  perYear: "alebo {price} ročne",
  vat: "Vrátane DPH. Platené plány ešte nie sú spustené a nič neúčtujeme.",
  row: { title: "Plány", action: "Porovnať plány" },
  paths: {
    active: {
      name: "Aktívny investor",
      plan: "Plus",
      body: "Pre investorov, ktorí si vyberajú jednotlivé akcie. Všetko z plánu Pasívny a navyše hodnotenie akcií.",
      action: "Otvoriť akcie",
      items: ["Skóre akcií so všetkými pravidlami", "Prehľad akcií a užší výber", "Stránky firiem", "Prehľady ETF a trhov z plánu Pasívny"],
    },
    passive: {
      name: "Pasívny investor",
      plan: "Pasívny",
      body: "Pre investorov, ktorí držia fondy. Hodnotenie ETF a stránky fondov spolu s dianím na trhu.",
      action: "Otvoriť ETF",
      items: ["Hodnotenie ETF so všetkými pravidlami", "Stránky fondov", "Indexy a stránka Ekonomika", "Kalendár hospodárskych výsledkov a ekonomických udalostí"],
    },
    overview: {
      name: "Prehľad trhu",
      plan: "Zadarmo",
      body: "Bezplatný účet. Metodika a termíny zverejnenia amerických údajov a rozhodnutí Fedu na stránke Prehľad sú prístupné. Indexy, stránka Ekonomika a stránka Kalendár pribudnú, keď to umožní licencia na údaje. Dovtedy sú v pláne Pasívny.",
      action: "Prečítať metodiku",
      items: ["Metodika so všetkými pravidlami a prahovými hodnotami", "Termíny zverejnenia amerických údajov a rozhodnutí Fedu na stránke Prehľad", "Indexy a stránka Ekonomika, keď to umožní licencia na údaje"],
    },
  },
  overviewLicensed: {
    body: "Bezplatný účet s prehľadom o dianí na trhu: indexy, stránka Ekonomika, kalendár a metodika.",
    action: "Otvoriť prehľad trhu",
    items: ["Metodika so všetkými pravidlami a prahovými hodnotami", "Indexy a stránka Ekonomika", "Kalendár hospodárskych výsledkov a ekonomických udalostí"],
  },
};

const messages: Record<Locale, PathMessages> = { en, sk };
export const getPathMessages = (locale: Locale): PathMessages => messages[locale];
