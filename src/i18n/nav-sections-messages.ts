import type { Locale } from "./index";

const copy = {
  en: { stocksTitle: "Stock screen", marketsCalendar: "Markets & calendar", calendar: "Calendar" },
  sk: { stocksTitle: "Prehľad akcií", marketsCalendar: "Trhy a kalendár", calendar: "Kalendár" },
} as const;

export function getNavSectionsMessages(locale: Locale) { return copy[locale]; }
