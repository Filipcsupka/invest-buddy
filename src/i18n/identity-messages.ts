import type { Locale } from "./index";

/** Who is signed in, shown in the sidebar footer and the phone header. Slovak text needs the native review (W23). */
const en = {
  region: "Your account",
  loading: "Checking sign-in",
  anon: "Not signed in",
  signIn: "Sign in",
  create: "Create free account",
  owner: "Owner",
  ownerState: "Signed in as owner",
  signedIn: "Signed in",
  account: "Account",
  signOut: "Sign out",
  signingOut: "Signing out",
  plan: { free: "Free", passive: "Passive", plus: "Plus", trial: "Trial" },
  trialLeft: { one: "1 day left", few: "{n} days left", other: "{n} days left", zero: "ends today" },
  openApp: "Open app",
  siteNav: "Site",
  freeAccount: "Free account",
  open: "Open",
  plus: "Plus",
  locked: "Plus, locked",
  lockedPassive: "Passive, locked",
  plusPage: {
    title: "Part of Plus",
    titlePassive: "Part of Passive",
    titleFree: "Open with a free account",
    body: "Preview this area before Plus billing opens.",
    sample: "SAMPLE preview",
    sampleNote: "The sample below uses invented companies. It shows the layout, not live data.",
    price: "Planned price: {price} per month. Nothing is charged before billing opens.",
    ownerNote: "No plan opens this page. It is private to the site owner.",
    create: "Create free account",
    signIn: "Sign in",
    areas: {
      dashboard: "Browse stock scores and open company pages.",
      company: "Read a company's score, rules and dated history.",
      scanner: "Filter the stock screen by state and sector.",
      stocks: "Explore stock screening results by state and sector.",
      calendar: "See upcoming earnings and economic releases.",
      heatmap: "See the stock screen grouped by sector and state.",
      ideas: "Read evidence collected for screened companies.",
      "track-record": "Review past signals, including the misses.",
      insiders: "Browse reported insider transactions.",
      portfolio: "See the published portfolio and its history.",
      etf: "Browse ETF ratings by cost, size and risk.",
      "etf/track-record": "Review the recorded ETF research results.",
      indices: "Browse market index data.",
      economy: "Browse economic data.",
      congress: "Browse reported congressional trades.",
      news: "Browse market news.",
      screener: "Browse fixed market lists by size and yield.",
      sizing: "A private page of the site owner.",
    },
  },
};

export type IdentityMessages = typeof en;

const sk: IdentityMessages = {
  region: "Váš účet",
  loading: "Overujeme prihlásenie",
  anon: "Neprihlásený",
  signIn: "Prihlásiť sa",
  create: "Vytvoriť bezplatný účet",
  owner: "Vlastník",
  ownerState: "Prihlásený ako vlastník",
  signedIn: "Prihlásený",
  account: "Účet",
  signOut: "Odhlásiť sa",
  signingOut: "Odhlasujeme vás",
  plan: { free: "Zadarmo", passive: "Pasívny", plus: "Plus", trial: "Na skúšku" },
  trialLeft: { one: "zostáva 1 deň", few: "zostávajú {n} dni", other: "zostáva {n} dní", zero: "končí dnes" },
  openApp: "Otvoriť aplikáciu",
  siteNav: "Web",
  freeAccount: "Bezplatný účet",
  open: "Otvorené",
  plus: "Plus",
  locked: "Plus, zamknuté",
  lockedPassive: "Pasívny, zamknuté",
  plusPage: {
    title: "Súčasť plánu Plus",
    titlePassive: "Súčasť plánu Pasívny",
    titleFree: "Otvorené s bezplatným účtom",
    body: "Pozrite si ukážku tejto časti ešte pred spustením platieb za plán Plus.",
    sample: "UKÁŽKA",
    sampleNote: "Ukážka nižšie používa vymyslené firmy. Ukazuje rozloženie, nie skutočné údaje.",
    price: "Plánovaná cena: {price} mesačne. Kým nespustíme platby, nič sa neúčtuje.",
    ownerNote: "Túto stránku neotvára žiadny plán. Je len pre vlastníka.",
    create: "Vytvoriť bezplatný účet",
    signIn: "Prihlásiť sa",
    areas: {
      dashboard: "Prezerajte si skóre akcií a stránky firiem.",
      company: "Pozrite si skóre firmy, pravidlá a históriu podľa dátumov.",
      scanner: "Filtrujte hodnotené akcie podľa stavu a sektora.",
      stocks: "Prezerajte si výsledky hodnotenia akcií podľa stavu a sektora.",
      calendar: "Pozrite si najbližšie termíny zverejnenia hospodárskych výsledkov a ekonomických údajov.",
      heatmap: "Pozrite si hodnotené akcie zoskupené podľa sektora a stavu.",
      ideas: "Pozrite si zozbierané podklady k hodnoteným firmám.",
      "track-record": "Pozrite si minulé signály vrátane neúspešných.",
      insiders: "Prezerajte si nahlásené obchody insiderov.",
      portfolio: "Pozrite si zverejnené portfólio a jeho históriu.",
      etf: "Prezerajte si hodnotenie ETF podľa nákladov, veľkosti a rizika.",
      "etf/track-record": "Pozrite si zaznamenané výsledky analýz ETF.",
      indices: "Prezerajte si údaje o burzových indexoch.",
      economy: "Prezerajte si makroekonomické údaje.",
      congress: "Prezerajte si nahlásené obchody členov Kongresu.",
      news: "Prezerajte si správy z trhov.",
      screener: "Prezerajte si pevné trhové zoznamy podľa veľkosti a výnosu.",
      sizing: "Súkromná stránka vlastníka.",
    },
  },
};

export function getIdentityMessages(locale: Locale): IdentityMessages {
  return locale === "sk" ? sk : en;
}

/** "12 days left". Slovak uses "dni" for 2 to 4 and "dní" from 5. */
export function trialLeftText(t: IdentityMessages, days: number, locale: Locale): string {
  if (days <= 0) return t.trialLeft.zero;
  if (days === 1) return t.trialLeft.one;
  const form = locale === "sk" && days >= 2 && days <= 4 ? t.trialLeft.few : t.trialLeft.other;
  return form.replace("{n}", String(days));
}
