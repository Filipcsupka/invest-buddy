import type { Locale } from "./index";

/**
 * Copy for the two investor paths on the dashboard and the pricing page. No digits: prices come from
 * src/app/[locale]/pricing/plans.ts and arrive as {price}. Wording follows ADR-001 and docs/wording-gate.md: a path describes what
 * the viewer can see, never what to do with a security, and promises no result. Slovak text needs the native review (W23).
 */
type PathCopy = { name: string; plan: string; body: string; action: string; items: string[] };

const en = {
  title: "Choose your path",
  lede: "Two ways to use InvestBuddy, depending on how you invest. Both use the same published rules, and neither is personal advice.",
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
      body: "For investors who choose individual stocks. Everything that is free, plus the stock screen.",
      action: "Open stocks",
      items: ["Stock scores with every rule", "Stock screen and shortlist", "Company pages"],
    },
    overview: {
      name: "Market overview",
      plan: "Free",
      body: "For investors who hold funds or follow the market. ETF ratings, fund pages, indices, the economy page, the calendar and the method are free.",
      action: "Open the market overview",
      items: ["ETF ratings with every rule", "Fund pages", "Indices and the economy page", "Earnings and macro calendar", "The method, with every rule and threshold"],
    },
  } satisfies Record<"active" | "overview", PathCopy>,
};

export type PathMessages = typeof en;

const sk: PathMessages = {
  title: "Vyberte si plán podľa toho, ako investujete",
  lede: "InvestBuddy môžete používať dvoma spôsobmi podľa toho, ako investujete. Oba vychádzajú z rovnakých zverejnených pravidiel a ani jeden neposkytuje osobné poradenstvo.",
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
      body: "Pre investorov, ktorí si vyberajú jednotlivé akcie. Všetko, čo je zadarmo, a navyše Prehľad akcií.",
      action: "Otvoriť akcie",
      items: ["Skóre akcií so všetkými pravidlami", "Prehľad akcií a užší výber", "Stránky firiem"],
    },
    overview: {
      name: "Prehľad trhu",
      plan: "Zadarmo",
      body: "Pre investorov, ktorí držia fondy alebo sledujú trh. Hodnotenie ETF, stránky fondov, indexy, stránka Ekonomika, kalendár aj metodika sú zadarmo.",
      action: "Otvoriť prehľad trhu",
      items: ["Hodnotenie ETF so všetkými pravidlami", "Stránky fondov", "Indexy a stránka Ekonomika", "Kalendár hospodárskych výsledkov a ekonomických udalostí", "Metodika so všetkými pravidlami a prahovými hodnotami"],
    },
  },
};

const messages: Record<Locale, PathMessages> = { en, sk };
export const getPathMessages = (locale: Locale): PathMessages => messages[locale];
