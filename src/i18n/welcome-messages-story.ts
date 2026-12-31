import type { Locale } from "./index";

/**
 * Copy for the Welcome story, the presentation below the hero (`Story` in src/components/welcome/story.tsx).
 * Rules: ADR-001 and docs/wording-gate.md. Describe the rules and the data; never tell a reader what to do with a security. No urgency,
 * no return claims, no user counts, no testimonials. Figures arrive as placeholders from code. Every sample figure says so.
 * SK: needs the native review (W23) before launch.
 */
const en = {
  dist: {
    title: "Where the sample universe stands",
    caption: "Rule states across the {n} invented sample companies",
    stamp: "Sample",
    count: "{n} of {total}",
  },
  checklist: {
    title: "The rule checklist for one company",
    lede: "Every company page has this checklist: the rule, what it needs, the stored value and the points. The company shown here is invented.",
    stamp: "Sample data",
    colRule: "Rule",
    colNeeds: "What it needs",
    colValue: "Stored value",
    colResult: "Result",
    colPoints: "Points",
  },
  strip: {
    title: "The sample universe at a glance",
    stamp: "Sample",
    note: "Seven invented companies, coloured by rule state.",
  },
  scanner: {
    title: "The stock screen, part of Plus",
    lede: "Every company in the universe in one table, with both scores, sortable and filterable by state and sector.",
    stamp: "Sample data",
    filters: { label: "Filters", all: "All states", sector: "Any sector", minScore: "Minimum score" },
    colCompany: "Company",
    colState: "State",
    colHistory: "Technical score, last {n} sessions",
    colStreak: "Days met",
    more: "The live table is part of Plus, together with rules-met streaks and advanced filters.",
    historyAria: "Technical score over the last {n} sessions, from {from}/10 to {to}/10",
  },
  record: {
    title: "How the track record will look",
    lede: "One line follows the stocks while their rules were met, the other a benchmark. Each miss is marked where it happened. The record starts with live data; this chart is invented to show the format.",
    stamp: "Sample, invented series",
    line: "Sample rule-state basket",
    bench: "Sample benchmark",
    miss: "Miss: criteria broken",
    axis: "Index, start = 100",
    aria: "Sample chart: two invented index lines over {n} weeks with {misses} marked misses. It shows the format only.",
    events: "Misses in this sample",
    event: "Week {week}: {ticker} moved to {state}",
  },
  areas: {
    chips: { open: "Open to all", free: "Free account", plus: "Plus", soon: "Opens soon" },
  },
  facts: {
    title: "Revenue from real filings",
    lede: "Unlike the samples on this page, these figures are real. They show annual revenue for a few well-known US companies, as each one reported it to the SEC, with a link to the filing.",
    stamp: "Real data from SEC EDGAR",
    caption: "Latest annual revenue reported on Form 10-K",
    colCompany: "Company",
    colRevenue: "Revenue",
    colChange: "Change on prior year",
    colPeriod: "Fiscal year ended",
    colFiling: "Filing",
    filing: "{form}, filed {date}",
    note: "The figures come from public filings and carry no score or rule state. They are rounded; the filing has the exact amount.",
    source: "Source: SEC EDGAR companyfacts, US government public data. Accessed {date}.",
  },
  open: {
    title: "Track record and data sources",
    lede: "The track record starts on the first day of live data. Each data source is listed with what the site shows from it today.",
    sourcesTitle: "Data sources and their status",
    colSource: "Source",
    colUse: "Used for",
    colStatus: "Status",
    sources: [
      { name: "SEC EDGAR", use: "Annual and quarterly reports, insider filings (Form 4)", status: "Public source. The revenue table on this page is open to all. Other filing views need a paid plan", ok: true },
      { name: "US Treasury, Federal Reserve, BLS", use: "Rates, inflation and other macro series", status: "Public source. The dashboard lists the dates of US data releases and Fed decisions, and the Calendar page is open to every visitor", ok: true },
      { name: "Stock prices", use: "Price rules, charts and the daily stock scores", status: "Sample stock prices on the public pages", ok: false },
    ],
  },
  plans: {
    title: "Free and Plus plans",
    lede: "Every plan uses the same published rules. A paid plan opens more areas; it never changes a score.",
    freePrice: "No card needed",
    compare: "See the full comparison",
  },
  faq: {
    title: "Questions",
    items: [
      { q: "Is this investment advice?", a: "No. The site applies one published rule set and shows the result. It gives no position sizes, price targets or personal instructions, and every visitor sees the same output. A rule state only says which published conditions a stock meets." },
      { q: "Where does the data come from?", a: "Filings come from SEC EDGAR and macro series from US government sources, all public. The stock scores on the public pages use sample data." },
      { q: "Why use sample stock data?", a: "So you can see how a stock score is built. The examples use invented companies. The revenue table uses figures from real filings and is labelled accordingly." },
      { q: "What does the free account include?", a: "The method with every rule and threshold, ETF ratings and fund pages, indices, the economy page, the calendar and saved preferences. Stock scores and the stock screen are part of Plus." },
      { q: "What happens to my data?", a: "We store your email address, a hash of your password, and your preferences. We use no tracking cookies, and your data is not sold. Product news by email is a separate opt-in." },
      { q: "Can I delete my account?", a: "Yes, from the account page. Deleting removes your profile and preferences. The privacy page lists what must be kept by law and for how long." },
      { q: "Who is behind InvestBuddy?", a: "The operator's name and contact details will be published with the legal pages, which are waiting for a lawyer's review." },
    ],
  },
  close: {
    title: "What you can use for free",
    body: "ETF ratings, fund pages, indices, the economy page, the calendar and the method are open to everyone. A free account saves your preferences. You do not need a card, and there is nothing to install.",
    create: "Create free account",
    signIn: "Sign in",
    signInLead: "Already have an account?",
  },
};

export type WelcomeStoryMessages = typeof en;

const sk: WelcomeStoryMessages = {
  dist: {
    title: "Rozloženie stavov v ukážke",
    caption: "Stavy vymyslených firiem v ukážke, spolu {n}",
    stamp: "Ukážka",
    count: "{n} z {total}",
  },
  checklist: {
    title: "Zoznam pravidiel jednej firmy",
    lede: "Takýto zoznam nájdete na stránke každej firmy: pravidlo, jeho podmienku, zistenú hodnotu a body. Táto firma je vymyslená.",
    stamp: "Ukážkové údaje",
    colRule: "Pravidlo",
    colNeeds: "Podmienka",
    colValue: "Zistená hodnota",
    colResult: "Výsledok",
    colPoints: "Body",
  },
  strip: {
    title: "Ukážkové akcie v skratke",
    stamp: "Ukážka",
    note: "Sedem vymyslených firiem, farba označuje ich stav.",
  },
  scanner: {
    title: "Prehľad akcií, súčasť plánu Plus",
    lede: "Všetky hodnotené firmy v jednej tabuľke s oboma skóre, ktorú môžete zoradiť a filtrovať podľa stavu a sektora.",
    stamp: "Ukážkové údaje",
    filters: { label: "Filtre", all: "Všetky stavy", sector: "Všetky sektory", minScore: "Minimálne skóre" },
    colCompany: "Firma",
    colState: "Stav",
    colHistory: "Technické skóre, posledných {n} obchodných dní",
    colStreak: "Dni so splnenými pravidlami",
    more: "Tabuľka so skutočnými údajmi je súčasťou plánu Plus, spolu so sériou dní so splnenými pravidlami a rozšírenými filtrami.",
    historyAria: "Vývoj technického skóre za posledných {n} obchodných dní, z {from}/10 na {to}/10",
  },
  record: {
    title: "Ako bude vyzerať história výsledkov",
    lede: "Jedna čiara ukazuje akcie v období, keď spĺňali pravidlá, druhá porovnávací index. Každý neúspech je vyznačený tam, kde nastal. História sa začne až so skutočnými údajmi. Tento graf používa fiktívne údaje a ukazuje len jej podobu.",
    stamp: "Ukážka, fiktívne údaje",
    line: "Ukážkový kôš akcií podľa stavu",
    bench: "Ukážkový porovnávací index",
    miss: "Neúspech: kritériá porušené",
    axis: "Index, začiatok = 100",
    aria: "Ukážkový graf: dve čiary z fiktívnych údajov za {n} týždňov, počet vyznačených neúspechov: {misses}. Ukazuje len podobu grafu.",
    events: "Neúspechy v tejto ukážke",
    event: "Týždeň {week}: {ticker}, nový stav „{state}“",
  },
  areas: {
    chips: { open: "Prístupné všetkým", free: "Bezplatný účet", plus: "Plus", soon: "Čoskoro" },
  },
  facts: {
    title: "Tržby zo skutočných hlásení",
    lede: "Na rozdiel od ukážok na tejto stránke sú tieto čísla skutočné. Ide o ročné tržby niekoľkých známych amerických firiem tak, ako ich vykázali pre SEC, s odkazom na hlásenie.",
    stamp: "Skutočné údaje zo SEC EDGAR",
    caption: "Posledné ročné tržby vykázané vo formulári 10-K",
    colCompany: "Firma",
    colRevenue: "Tržby",
    colChange: "Medziročná zmena",
    colPeriod: "Koniec fiškálneho roka",
    colFiling: "Hlásenie",
    filing: "{form}, podané {date}",
    note: "Čísla pochádzajú z verejných hlásení a neuvádzame pri nich skóre ani stav. Sú zaokrúhlené, presnú sumu nájdete v hlásení.",
    source: "Zdroj: SEC EDGAR companyfacts, verejné údaje vlády USA. Získané {date}.",
  },
  open: {
    title: "História výsledkov a zdroje údajov",
    lede: "História výsledkov sa začne prvým dňom skutočných údajov. Pri každom zdroji je uvedené, čo z neho web dnes zobrazuje.",
    sourcesTitle: "Zdroje údajov a ich stav",
    colSource: "Zdroj",
    colUse: "Na čo slúži",
    colStatus: "Stav",
    sources: [
      { name: "SEC EDGAR", use: "Ročné a štvrťročné správy, obchody insiderov z hlásení Form 4", status: "Verejný zdroj. Tabuľka tržieb na tejto stránke je prístupná všetkým. Ostatné prehľady hlásení sú v platenom pláne", ok: true },
      { name: "US Treasury, Federal Reserve, BLS", use: "Úrokové sadzby, inflácia a ďalšie makroekonomické údaje", status: "Verejný zdroj. V Prehľade sú termíny zverejnenia údajov z USA a rozhodnutí Fedu. Stránka Kalendár je prístupná všetkým návštevníkom", ok: true },
      { name: "Ceny akcií", use: "Cenové pravidlá, grafy a denné skóre akcií", status: "Na verejných stránkach sú ukážkové ceny akcií", ok: false },
    ],
  },
  plans: {
    title: "Plány Zadarmo a Plus",
    lede: "Každý plán používa rovnaké zverejnené pravidlá. Platený plán sprístupní viac častí webu, skóre však nikdy nemení.",
    freePrice: "Bez platobnej karty",
    compare: "Zobraziť celé porovnanie",
  },
  faq: {
    title: "Časté otázky",
    items: [
      { q: "Je to investičné poradenstvo?", a: "Nie. Web hodnotí akcie podľa zverejnených pravidiel a ukazuje výsledok. Neuvádza veľkosti pozícií, cieľové ceny ani osobné pokyny a každý návštevník vidí to isté. Stav hovorí len o tom, ktoré zverejnené podmienky akcia spĺňa." },
      { q: "Odkiaľ pochádzajú údaje?", a: "Hlásenia firiem pochádzajú z databázy SEC EDGAR a makroekonomické údaje zo zdrojov vlády USA. Všetky sú verejné. Skóre akcií na verejných stránkach sú ukážkové." },
      { q: "Prečo používate ukážkové údaje o akciách?", a: "Aby ste videli, ako vzniká skóre akcie. V ukážkach sú vymyslené firmy. Tabuľka tržieb čerpá zo skutočných hlásení, čo je pri nej uvedené." },
      { q: "Čo obsahuje bezplatný účet?", a: "Metodiku so všetkými pravidlami a prahovými hodnotami, hodnotenie ETF a stránky fondov, indexy, stránku Ekonomika, kalendár a uložené nastavenia. Skóre akcií a Prehľad akcií patria do plánu Plus." },
      { q: "Čo sa deje s mojimi údajmi?", a: "Ukladáme vašu e-mailovú adresu, odtlačok (hash) hesla a vaše nastavenia. Nepoužívame sledovacie cookies a údaje nepredávame. Novinky vám pošleme e-mailom len vtedy, ak nám na to dáte samostatný súhlas." },
      { q: "Môžem svoj účet zmazať?", a: "Áno, na stránke účtu. Spolu s účtom sa zmaže aj váš profil a nastavenia. Na stránke o ochrane súkromia nájdete, čo musíme podľa zákona uchovať a ako dlho." },
      { q: "Kto stojí za InvestBuddy?", a: "Meno a kontaktné údaje prevádzkovateľa zverejníme spolu s právnymi textami, ktoré ešte musí skontrolovať právnik." },
    ],
  },
  close: {
    title: "Čo môžete používať zadarmo",
    body: "Hodnotenie ETF, stránky fondov, indexy, stránka Ekonomika, kalendár aj metodika sú prístupné všetkým. Bezplatný účet vám uloží nastavenia. Nepotrebujete platobnú kartu ani nič inštalovať.",
    create: "Vytvoriť bezplatný účet",
    signIn: "Prihlásiť sa",
    signInLead: "Už máte účet?",
  },
};

const dictionaries: Record<Locale, WelcomeStoryMessages> = { en, sk };

export function getWelcomeStoryMessages(locale: Locale): WelcomeStoryMessages {
  return dictionaries[locale];
}
