export const locales = ["en", "sk"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";
export const localeCookie = "NEXT_LOCALE";

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

const en = {
  loading: "Loading the screen…",
  errors: {
    notFoundTitle: "Page not found",
    notFoundBody: "The address may be mistyped, or the ticker is not in the sample universe.",
    notFoundBodyLive: "The address may be mistyped, or the ticker is not in the screening universe.",
    notFoundAction: "Open the dashboard",
    notFoundSearch: "Search for a ticker or a page, or go to one of the main pages.",
    notFoundLinksLabel: "Main pages",
    notFoundLinks: { home: "Home", methodology: "Methodology", pricing: "Pricing" },
    errorTitle: "This screen could not be loaded",
    errorBody: "Something failed while the page was being scored. Try again. If it keeps failing, the data source may be unavailable.",
    retry: "Try again",
    homeAction: "Back to home",
    requestIdHint: "If you contact us, quote this reference:",
    rateLimitedTitle: "Too many requests",
    rateLimitedBody: "You sent requests faster than we allow. Wait a moment and try again.",
    maintenanceTitle: "Back shortly",
    maintenanceBody: "The site is down for maintenance. Please try again in a few minutes.",
  },
};

const sk: typeof en = {
  loading: "Načítavame prehľad…",
  errors: {
    notFoundTitle: "Stránka sa nenašla",
    notFoundBody: "V adrese môže byť preklep alebo akcia s týmto tickerom nepatrí medzi ukážkové akcie.",
    notFoundBodyLive: "V adrese môže byť preklep alebo akcia s týmto tickerom nepatrí medzi hodnotené akcie.",
    notFoundAction: "Otvoriť prehľad",
    notFoundSearch: "Vyhľadajte ticker alebo stránku, alebo prejdite na jednu z hlavných stránok.",
    notFoundLinksLabel: "Hlavné stránky",
    notFoundLinks: { home: "Úvod", methodology: "Metodika", pricing: "Cenník" },
    errorTitle: "Prehľad sa nepodarilo načítať",
    errorBody: "Pri výpočte skóre pre túto stránku nastala chyba. Skúste to znova. Ak sa chyba opakuje, zdroj údajov môže byť nedostupný.",
    retry: "Skúsiť znova",
    homeAction: "Späť na úvod",
    requestIdHint: "Ak nás kontaktujete, uveďte tento kód:",
    rateLimitedTitle: "Príliš veľa požiadaviek",
    rateLimitedBody: "Posielate požiadavky rýchlejšie, než povoľujeme. Chvíľu počkajte a skúste to znova.",
    maintenanceTitle: "Čoskoro sa vrátime",
    maintenanceBody: "Na stránke prebieha údržba. Skúste to znova o niekoľko minút.",
  },
};

export type StatusMessages = typeof en;
export const statusMessages: Record<Locale, StatusMessages> = { en, sk };

export function getStatusMessages(locale: Locale): StatusMessages {
  return statusMessages[locale];
}
