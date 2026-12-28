import type { Locale } from "./index";

const en = {
  stamp: "Sample",
  notes: {
    filings: "The sample below shows the layout with an invented company, invented people and invented filings. It contains no live data.",
    headlines: "The sample below shows the layout with invented companies and headlines. It contains no live data.",
    trades: "The sample below shows the layout with invented members, companies and trades. It contains no live data.",
    events: "The sample below shows the layout with invented companies and events. It contains no live data.",
    companies: "The sample below shows the layout with invented companies and figures. It contains no live data.",
  },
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
    filings: "Na ukážke nižšie vidíte rozloženie stránky s vymyslenou firmou, osobami a hláseniami. Neobsahuje skutočné údaje.",
    headlines: "Na ukážke nižšie vidíte rozloženie stránky s vymyslenými firmami a titulkami. Neobsahuje skutočné údaje.",
    trades: "Na ukážke nižšie vidíte rozloženie stránky s vymyslenými členmi Kongresu, firmami a obchodmi. Neobsahuje skutočné údaje.",
    events: "Na ukážke nižšie vidíte rozloženie stránky s vymyslenými firmami a udalosťami. Neobsahuje skutočné údaje.",
    companies: "Na ukážke nižšie vidíte rozloženie stránky s vymyslenými firmami a číslami. Neobsahuje skutočné údaje.",
  },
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
      { happened: ["Štvrťročné tržby rástli rýchlejšie ako v predchádzajúcom štvrťroku.", "Firma pri zverejnení výsledkov zvýšila celoročný výhľad."], evidence: ["Ukážkové hlásenie 10-Q", "Ukážkové zverejnenie výsledkov"] },
      { happened: ["Štvrťročné tržby medziročne klesli.", "Firma pri zverejnení výsledkov znížila celoročný výhľad."], evidence: ["Ukážkové hlásenie 10-Q", "Ukážkové hlásenie 8-K"] },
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
