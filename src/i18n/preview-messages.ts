import type { Locale } from "./index";

const en = {
  stamp: "Sample",
  notes: {
    funds: "The sample below uses invented funds and figures. It shows the layout, not live data.",
    indices: "The sample below uses invented indices and figures. It shows the layout, not live data.",
    figures: "The sample below uses invented figures. It shows the layout, not live data.",
    dates: "The sample below uses invented companies and dates. It shows the layout, not live data.",
    filings: "The sample below uses an invented company, invented people and invented filings. It shows the layout, not live data.",
    headlines: "The sample below uses invented companies and headlines. It shows the layout, not live data.",
    trades: "The sample below uses invented members, companies and trades. It shows the layout, not live data.",
    events: "The sample below uses invented companies and events. It shows the layout, not live data.",
    companies: "The sample below uses invented companies and figures. It shows the layout, not live data.",
  },
  etf: { title: "Sample ETF ratings" },
  indices: { title: "Sample indices" },
  economy: { title: "Sample par yields" },
  calendar: { earnings: "Sample earnings dates", macro: "Sample economic releases" },
  insiders: { title: "Sample insider filings", people: ["Sample officer A", "Sample director B", "Sample officer C", "Sample director D"] },
  news: {
    title: "Sample headlines",
    headlines: [
      "Northwind Semiconductors reports quarterly results",
      "Bluefin Payments and Alder Peak Networks announce a partnership",
      "Harbor Lane Software names a new chief financial officer",
      "Saltmarsh Energy lowers its full-year outlook",
    ],
  },
  congress: { title: "Sample disclosures", member: "Sample member {letter}", owners: { self: "Self", spouse: "Spouse", joint: "Joint" } },
  ideas: {
    title: "Sample recorded events",
    event: "Recorded event",
    items: [
      { happened: ["Quarterly revenue grew faster than in the quarter before.", "The earnings release raised full-year guidance."], evidence: ["Sample 10-Q", "Sample earnings release"] },
      { happened: ["Quarterly revenue fell year on year.", "The earnings release cut full-year guidance."], evidence: ["Sample 10-Q", "Sample 8-K"] },
    ],
  },
  screener: {
    title: "Sample market list",
    sectors: { chips: "Semiconductors", software: "Software", networks: "Networking", payments: "Payments", biotech: "Biotechnology", energy: "Energy", robotics: "Robotics" },
  },
};

const sk: typeof en = {
  stamp: "Ukážka",
  notes: {
    funds: "Ukážka nižšie používa vymyslené fondy a čísla. Ukazuje rozloženie, nie skutočné údaje.",
    indices: "Ukážka nižšie používa vymyslené indexy a čísla. Ukazuje rozloženie, nie skutočné údaje.",
    figures: "Ukážka nižšie používa vymyslené čísla. Ukazuje rozloženie, nie skutočné údaje.",
    dates: "Ukážka nižšie používa vymyslené firmy a dátumy. Ukazuje rozloženie, nie skutočné údaje.",
    filings: "Ukážka nižšie používa vymyslenú firmu, vymyslené osoby a vymyslené hlásenia. Ukazuje rozloženie, nie skutočné údaje.",
    headlines: "Ukážka nižšie používa vymyslené firmy a titulky. Ukazuje rozloženie, nie skutočné údaje.",
    trades: "Ukážka nižšie používa vymyslených členov, firmy a obchody. Ukazuje rozloženie, nie skutočné údaje.",
    events: "Ukážka nižšie používa vymyslené firmy a udalosti. Ukazuje rozloženie, nie skutočné údaje.",
    companies: "Ukážka nižšie používa vymyslené firmy a čísla. Ukazuje rozloženie, nie skutočné údaje.",
  },
  etf: { title: "Ukážka hodnotenia ETF" },
  indices: { title: "Ukážka indexov" },
  economy: { title: "Ukážka výnosov (par yield)" },
  calendar: { earnings: "Ukážka termínov výsledkov", macro: "Ukážka ekonomických údajov" },
  insiders: { title: "Ukážka hlásení insiderov", people: ["Ukážkový člen vedenia A", "Ukážkový člen správnej rady B", "Ukážkový člen vedenia C", "Ukážkový člen správnej rady D"] },
  news: {
    title: "Ukážka titulkov",
    headlines: [
      "Northwind Semiconductors zverejnila štvrťročné výsledky",
      "Bluefin Payments a Alder Peak Networks oznámili partnerstvo",
      "Harbor Lane Software vymenovala nového finančného riaditeľa",
      "Saltmarsh Energy znížila celoročný výhľad",
    ],
  },
  congress: { title: "Ukážka hlásení", member: "Ukážkový člen {letter}", owners: { self: "Člen", spouse: "Manžel alebo manželka", joint: "Spoločne" } },
  ideas: {
    title: "Ukážka zaznamenaných udalostí",
    event: "Zaznamenaná udalosť",
    items: [
      { happened: ["Štvrťročné tržby rástli rýchlejšie ako v predchádzajúcom štvrťroku.", "Výsledková správa zvýšila celoročný výhľad."], evidence: ["Ukážkové hlásenie 10-Q", "Ukážková výsledková správa"] },
      { happened: ["Štvrťročné tržby medziročne klesli.", "Výsledková správa znížila celoročný výhľad."], evidence: ["Ukážkové hlásenie 10-Q", "Ukážkové hlásenie 8-K"] },
    ],
  },
  screener: {
    title: "Ukážka trhového zoznamu",
    sectors: { chips: "Polovodiče", software: "Softvér", networks: "Siete", payments: "Platby", biotech: "Biotechnológie", energy: "Energetika", robotics: "Robotika" },
  },
};

export type PreviewMessages = typeof en;
const catalog: Record<Locale, PreviewMessages> = { en, sk };
export function getPreviewMessages(locale: Locale): PreviewMessages {
  return catalog[locale];
}
