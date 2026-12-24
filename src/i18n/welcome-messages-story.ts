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
    title: "One company, every rule",
    lede: "The checklist each company page shows: the rule, what it needs, the stored value and the points. This one is an invented company.",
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
    lede: "One line for the stocks while their rules were met, one for a benchmark, and every miss marked where it happened. The record starts with live data; this chart is invented to show the format.",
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
    title: "Real filings, plain numbers",
    lede: "This is not sample data. Annual revenue for a few well-known US companies, as each one reported it to the SEC, with a link to the filing.",
    stamp: "Real data from SEC EDGAR",
    caption: "Latest annual revenue reported on Form 10-K",
    colCompany: "Company",
    colRevenue: "Revenue",
    colChange: "Change on prior year",
    colPeriod: "Fiscal year ended",
    colFiling: "Filing",
    filing: "{form}, filed {date}",
    note: "Plain facts from public filings, no score and no rule state. Figures are rounded; the filing holds the exact amount.",
    source: "Source: SEC EDGAR companyfacts, US government public data. Accessed {date}.",
  },
  open: {
    title: "Everything is on the record",
    lede: "Trust has to be checkable. The track record starts on the first day of live data, and each source says what the site shows from it today.",
    sourcesTitle: "Data sources and their status",
    colSource: "Source",
    colUse: "Used for",
    colStatus: "Status",
    sources: [
      { name: "SEC EDGAR", use: "Annual and quarterly reports, insider filings (Form 4)", status: "Public source. The revenue table on this page is open to all. Other filing views need a paid plan", ok: true },
      { name: "US Treasury, Federal Reserve, BLS", use: "Rates, inflation and other macro series", status: "Public source. The dashboard lists the dates of US data releases and Fed decisions for every visitor. The Calendar page and other series are part of Passive", ok: true },
      { name: "Market prices", use: "Price rules, charts and the daily scores", status: "Licence in progress. Sample data until then", ok: false },
    ],
  },
  plans: {
    title: "Three plans, one set of rules",
    lede: "Every plan uses the same published rules. A paid plan opens more areas; it never changes a score.",
    freePrice: "No card needed",
    compare: "See the full comparison",
  },
  faq: {
    title: "Questions",
    items: [
      { q: "Is this investment advice?", a: "No. The site applies one published rule set and shows the result. It gives no position sizes, price targets or personal instructions, and every visitor sees the same output. A rule state describes the rules, not a trade." },
      { q: "Where does the data come from?", a: "Filings come from SEC EDGAR and macro series from US government sources, all public. Market prices need a licence for public display. Until it is in place, the scores on this site are sample data." },
      { q: "Why sample data?", a: "So you can see exactly how a score is built before live scores open. The sample uses invented companies, so no figure can be mistaken for a rating of a real one. The section with real filings is the exception and is marked as real." },
      { q: "What does the free account include?", a: "The method with every rule and threshold, the dates of US data releases and Fed decisions on the dashboard, and saved preferences. The Calendar page, indices and the economy page join once the data licence allows. ETF ratings are part of Passive. Stock scores and the stock screen are part of Plus." },
      { q: "What happens to my data?", a: "We store your email address, a hash of your password, and your preferences. No tracking cookies, no data sales. Product news by email is a separate opt-in." },
      { q: "Can I delete my account?", a: "Yes, from the account page. Deleting removes your profile and preferences. The privacy page lists what must be kept by law and for how long." },
      { q: "Who is behind InvestBuddy?", a: "The operator's name and contact details will be published with the legal pages, which are waiting for a lawyer's review." },
    ],
  },
  close: {
    title: "See the working for yourself",
    body: "A free account opens the method and the dates of US data releases on the dashboard. No card, nothing to install.",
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
    title: "Jedna firma, všetky pravidlá",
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
    title: "Skutočné hlásenia, jasné čísla",
    lede: "Toto nie sú ukážkové údaje. Ročné tržby niekoľkých známych amerických firiem presne tak, ako ich vykázali pre SEC, s odkazom na hlásenie.",
    stamp: "Skutočné údaje zo SEC EDGAR",
    caption: "Posledné ročné tržby vykázané vo formulári 10-K",
    colCompany: "Firma",
    colRevenue: "Tržby",
    colChange: "Medziročná zmena",
    colPeriod: "Koniec fiškálneho roka",
    colFiling: "Hlásenie",
    filing: "{form}, podané {date}",
    note: "Len údaje z verejných hlásení, bez skóre a bez stavu. Čísla sú zaokrúhlené, presnú sumu nájdete v hlásení.",
    source: "Zdroj: SEC EDGAR companyfacts, verejné údaje vlády USA. Získané {date}.",
  },
  open: {
    title: "Všetko si môžete overiť",
    lede: "Dôvera sa musí dať overiť. História výsledkov sa začne prvým dňom skutočných údajov a pri každom zdroji je uvedené, čo z neho web dnes zobrazuje.",
    sourcesTitle: "Zdroje údajov a ich stav",
    colSource: "Zdroj",
    colUse: "Na čo slúži",
    colStatus: "Stav",
    sources: [
      { name: "SEC EDGAR", use: "Ročné a štvrťročné správy, obchody insiderov z hlásení Form 4", status: "Verejný zdroj. Tabuľka tržieb na tejto stránke je prístupná všetkým. Ostatné prehľady hlásení sú v platenom pláne", ok: true },
      { name: "US Treasury, Federal Reserve, BLS", use: "Úrokové sadzby, inflácia a ďalšie makroekonomické údaje", status: "Verejný zdroj. Stránka Prehľad ukazuje každému návštevníkovi termíny zverejnenia amerických údajov a rozhodnutí Fedu. Stránka Kalendár a ostatné makroekonomické údaje patria do plánu Pasívny", ok: true },
      { name: "Trhové ceny", use: "Cenové pravidlá, grafy a denné skóre", status: "Licenciu vybavujeme. Dovtedy ukážkové údaje", ok: false },
    ],
  },
  plans: {
    title: "Tri plány, rovnaké pravidlá",
    lede: "Každý plán používa rovnaké zverejnené pravidlá. Platený plán sprístupní viac častí webu, skóre však nikdy nemení.",
    freePrice: "Bez platobnej karty",
    compare: "Zobraziť celé porovnanie",
  },
  faq: {
    title: "Časté otázky",
    items: [
      { q: "Je to investičné poradenstvo?", a: "Nie. Web hodnotí akcie podľa zverejnených pravidiel a ukazuje výsledok. Neuvádza veľkosti pozícií, cieľové ceny ani osobné pokyny a každý návštevník vidí to isté. Stav hovorí o pravidlách, nie o tom, či obchodovať." },
      { q: "Odkiaľ pochádzajú údaje?", a: "Hlásenia firiem pochádzajú z databázy SEC EDGAR a makroekonomické údaje zo zdrojov vlády USA. Všetky sú verejné. Na verejné zobrazovanie trhových cien potrebujeme licenciu. Kým ju nebudeme mať, skóre na tomto webe sú ukážkové." },
      { q: "Prečo ukážkové údaje?", a: "Aby ste presne videli, ako skóre vzniká, ešte skôr, než spustíme skutočné skóre. V ukážke sú vymyslené firmy, aby si nikto nepomýlil ukážkové číslo s hodnotením skutočnej firmy. Výnimkou je časť so skutočnými hláseniami, ktorá je tak aj označená." },
      { q: "Čo obsahuje bezplatný účet?", a: "Metodiku so všetkými pravidlami a prahovými hodnotami, termíny zverejnenia amerických údajov a rozhodnutí Fedu na stránke Prehľad a uložené nastavenia. Stránka Kalendár, indexy a stránka Ekonomika pribudnú, keď to umožní licencia na údaje. Hodnotenie ETF patrí do plánu Pasívny. Skóre akcií a prehľad akcií patria do plánu Plus." },
      { q: "Čo sa deje s mojimi údajmi?", a: "Ukladáme vašu e-mailovú adresu, odtlačok (hash) hesla a vaše nastavenia. Nepoužívame sledovacie cookies a údaje nepredávame. Novinky vám pošleme e-mailom len vtedy, ak nám na to dáte samostatný súhlas." },
      { q: "Môžem svoj účet zmazať?", a: "Áno, na stránke účtu. Spolu s účtom sa zmaže aj váš profil a nastavenia. Na stránke o ochrane súkromia nájdete, čo musíme podľa zákona uchovať a ako dlho." },
      { q: "Kto stojí za InvestBuddy?", a: "Meno a kontaktné údaje prevádzkovateľa zverejníme spolu s právnymi textami, ktoré ešte musí skontrolovať právnik." },
    ],
  },
  close: {
    title: "Presvedčte sa sami, ako skóre vzniká",
    body: "S bezplatným účtom sa dostanete k metodike a k termínom zverejnenia amerických údajov na stránke Prehľad. Bez platobnej karty a bez inštalácie.",
    create: "Vytvoriť bezplatný účet",
    signIn: "Prihlásiť sa",
    signInLead: "Už máte účet?",
  },
};

const dictionaries: Record<Locale, WelcomeStoryMessages> = { en, sk };

export function getWelcomeStoryMessages(locale: Locale): WelcomeStoryMessages {
  return dictionaries[locale];
}
