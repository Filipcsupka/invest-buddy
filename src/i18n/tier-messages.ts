import { fill, plural, type Locale } from "./index";
import type { Plural } from "./messages";
import type { TierId } from "@/config/tiers";

/**
 * Lock card, badge and depth-note copy for the tiers (docs/tier-map.md). Kept apart from messages.ts so parallel branches do not collide.
 * Wording follows ADR-001 and docs/wording-gate.md: describe what is behind the lock, give no instruction to act on a security.
 * `teaser` has one line per paid id; `limit` has the depth note for ids with a limit. Placeholders: {n} count, {days} day phrase.
 */
const en = {
  badge: "Paid",
  badgeHint: "This part is in the paid tier. You see it because you are an admin.",
  lockTitle: "In the paid tier",
  lockSuffix: "The status, score and rules stay open to everyone.",
  previewNote: "Preview of the free tier (?view=free).",
  days: { one: "{n} day", few: "{n} days", many: "{n} days", other: "{n} days" } as Plural,
  teaser: {
    "scanner-filters-advanced": "Filter by source or show only stocks in the portfolio. Sort by company data, technical score, evidence coverage, verdict, ticker or sector.",
    "scanner-streak": "How many days each ticker has met its rules, and how many gained or lost rules.",
    "insiders-history": "Insider events older than the free window.",
    "ideas-list": "The list of ideas with their evidence.",
    "idea-card": "The full idea card for this ticker, with its evidence and sources.",
    "score-history": "The score history beyond the free window.",
    "discovery-list": "New names found beyond the fixed screen.",
    "saved-screens": "More saved screens.",
    watchlist: "A longer watchlist.",
    "alerts-daily": "Daily alerts when a ticker changes state, for more tickers.",
    "csv-export": "Download of the table as a CSV file.",
    "insiders-filters": "Filters for insider events by role, transaction type and size.",
    "company-sec-history": "SEC filing history beyond the free window.",
  } as Partial<Record<TierId, string>>,
  limit: {
    "insiders-history": "The free tier shows events from the last {days}. Older events are in the paid tier.",
    "score-history": "The free tier shows the last {days}. The rest of the history is in the paid tier.",
    "saved-screens": "The free tier keeps {n} saved screens.",
    watchlist: "The free tier keeps {n} tickers on a watchlist.",
    "alerts-daily": "The free tier allows alerts for {n} tickers.",
    "company-sec-history": "The free tier shows SEC filings from the last {n} years. Older filings are in the paid tier.",
  } as Partial<Record<TierId, string>>,
};

export type TierMessages = typeof en;

const sk: TierMessages = {
  badge: "Platené",
  badgeHint: "Táto časť patrí do plateného plánu. Vidíte ju, lebo ste prihlásený ako vlastník.",
  lockTitle: "V platenom pláne",
  lockSuffix: "Stav, skóre a pravidlá sú prístupné všetkým.",
  previewNote: "Náhľad bezplatného plánu (?view=free).",
  days: { one: "{n} deň", few: "{n} dni", many: "{n} dňa", other: "{n} dní" },
  teaser: {
    "scanner-filters-advanced": "Filtrovanie podľa zdroja a možnosť zobraziť iba akcie v portfóliu. Zoradenie podľa údajov o firme, technického skóre, dostupnosti údajov, vyhodnotenia, tickera alebo sektora.",
    "scanner-streak": "Koľko dní akcia spĺňa svoje pravidlá a pri koľkých akciách splnené pravidlá pribudli alebo ubudli.",
    "insiders-history": "Obchody insiderov staršie, než ukazuje bezplatný plán.",
    "ideas-list": "Zoznam nápadov aj s podkladmi.",
    "idea-card": "Celá karta nápadu pre túto akciu s podkladmi a zdrojmi.",
    "score-history": "Dlhšia história skóre, než akú ukazuje bezplatný plán.",
    "discovery-list": "Nové akcie nájdené mimo stáleho zoznamu hodnotených akcií.",
    "saved-screens": "Viac uložených filtrov.",
    watchlist: "Viac akcií v zozname sledovaných.",
    "alerts-daily": "Denné upozornenia na zmeny stavu pri väčšom počte akcií.",
    "csv-export": "Stiahnutie tabuľky ako súboru CSV.",
    "insiders-filters": "Filtre obchodov insiderov podľa funkcie, typu transakcie a objemu.",
    "company-sec-history": "Dlhšia história hlásení pre SEC, než akú ukazuje bezplatný plán.",
  },
  limit: {
    "insiders-history": "V bezplatnom pláne vidíte obchody insiderov za posledných {days}. Staršie sú v platenom pláne.",
    "score-history": "V bezplatnom pláne vidíte históriu za posledných {days}. Zvyšok je v platenom pláne.",
    "saved-screens": "Počet uložených filtrov v bezplatnom pláne: {n}.",
    watchlist: "Počet sledovaných akcií v bezplatnom pláne: {n}.",
    "alerts-daily": "Počet akcií s upozorneniami v bezplatnom pláne: {n}.",
    "company-sec-history": "Počet rokov, za ktoré v bezplatnom pláne vidíte hlásenia pre SEC: {n}. Staršie sú v platenom pláne.",
  },
};

const catalog: Record<Locale, TierMessages> = { en, sk };
export const getTierMessages = (locale: Locale): TierMessages => catalog[locale];

/** Lock card line for a paid id: what is behind the lock, an optional page detail such as a count, and the open-status note. */
export function lockBody(locale: Locale, id: TierId, detail?: string): string {
  const m = catalog[locale];
  return [m.teaser[id], detail, m.lockSuffix].filter(Boolean).join(" ");
}

/** Depth note for a limited id. `n` is the free limit from TIER_LIMITS; day-based notes get the plural day phrase. */
export function limitNote(locale: Locale, id: TierId, n: number | null): string {
  const template = catalog[locale].limit[id] ?? "";
  if (n === null) return "";
  return fill(template, { n, days: plural(locale, catalog[locale].days, n) });
}
