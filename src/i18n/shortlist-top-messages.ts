import type { Locale } from "@/i18n";
import type { Theme } from "@/universe/themes";

const copy = {
  en: {
    title: "Highest ranked by the rules",
    intro: "The first {n} of {kept} names follow the published screening rules; themes above the {cap}% model portfolio cap come after other names.",
    columns: { rank: "Rank", ticker: "Ticker", company: "Company score", companyShort: "Company", technical: "Technical score", technicalShort: "Technical", theme: "Theme", notes: "Notes" },
    dataCoverage: "Data {n}/10",
    technicalCoverage: "Technical data {n}/10",
    themeOverCap: "Over {cap}% model portfolio cap",
    sectorOverCap: "{sector} over {cap}% sector cap",
    placedByLens: "Placed after the names above: theme over the {cap}% model portfolio cap",
    lensTitle: "Model portfolio lens",
    lensLine: "Model portfolio: {themes}.",
    lensOtherWeights: "Other shown themes in the model portfolio: {themes}.",
    lensOverSectors: "Sectors above the model portfolio cap: {sectors}.",
    lensWiden: "The names here widen it with {themes}.",
    lensNoOver: "No named theme in the model portfolio is above {cap}%.",
    lensMissing: "No model portfolio snapshot is stored, so the shortlist order is shown unchanged.",
    lensSourcePublic: "From the public model portfolio of {date}. Weights are rounded to whole percent; no position sizes. Not personal investment advice.",
    lensSourceOwner: "From the stored IBKR snapshot of {date}, exact weights.",
    fullShortlist: "Full shortlist ({count})",
    allSetup: "All {state} names ({count})",
    more: "Open the full shortlist",
    empty: "No {state} name is left on the shortlist today.",
    themes: {
      "ai-semis": "AI and semiconductors", "cloud-software": "Cloud and software", cybersecurity: "Cybersecurity", robotics: "Robotics and automation",
      healthcare: "Healthcare and biotech", fintech: "Fintech", "energy-ev": "Energy and EV", industrials: "Industrials", consumer: "Consumer", other: "Other",
      unknown: "Unknown theme",
    } satisfies Record<Theme, string>,
  },
  sk: {
    title: "Najvyššie podľa pravidiel",
    intro: "Prvých {n} z {kept} firiem je zoradených podľa zverejnených pravidiel skríningu; témy nad limitom {cap} % v modelovom portfóliu nasledujú za ostatnými.",
    columns: { rank: "Poradie", ticker: "Ticker", company: "Skóre firmy", companyShort: "Firma", technical: "Technické skóre", technicalShort: "Technika", theme: "Téma", notes: "Poznámky" },
    dataCoverage: "Údaje {n}/10",
    technicalCoverage: "Technické údaje {n}/10",
    themeOverCap: "Nad limitom {cap} % modelového portfólia",
    sectorOverCap: "{sector} nad limitom sektora {cap} %",
    placedByLens: "Za ostatnými: téma nad limitom {cap} % v modelovom portfóliu",
    lensTitle: "Pohľad modelového portfólia",
    lensLine: "Modelové portfólio: {themes}.",
    lensOtherWeights: "Ďalšie zobrazené témy v modelovom portfóliu: {themes}.",
    lensOverSectors: "Sektory nad limitom modelového portfólia: {sectors}.",
    lensWiden: "Firmy v tomto výbere ho rozširujú o {themes}.",
    lensNoOver: "Žiadna pomenovaná téma v modelovom portfóliu nie je nad {cap} %.",
    lensMissing: "Snímka modelového portfólia nie je uložená, preto je poradie užšieho výberu zobrazené bez zmeny.",
    lensSourcePublic: "Podľa verejného modelového portfólia k {date}. Váhy sú zaokrúhlené na celé percentá, bez veľkosti pozícií. Nejde o osobné investičné poradenstvo.",
    lensSourceOwner: "Podľa uloženej snímky IBKR k {date}, presné váhy.",
    fullShortlist: "Celý užší výber ({count})",
    allSetup: "Všetky firmy v stave {state} ({count})",
    more: "Otvoriť celý užší výber",
    empty: "Dnes v užšom výbere nezostala žiadna firma v stave {state}.",
    themes: {
      "ai-semis": "AI a polovodiče", "cloud-software": "Cloud a softvér", cybersecurity: "Kybernetická bezpečnosť", robotics: "Robotika a automatizácia",
      healthcare: "Zdravotníctvo a biotech", fintech: "Fintech", "energy-ev": "Energetika a elektromobily", industrials: "Priemysel", consumer: "Spotreba", other: "Ostatné",
      unknown: "Neznáma téma",
    } satisfies Record<Theme, string>,
  },
} as const;

export type ShortlistTopMessages = (typeof copy)["en"];
export const getShortlistTopMessages = (locale: Locale): ShortlistTopMessages => copy[locale] as unknown as ShortlistTopMessages;
export const themeLabel = (locale: Locale, theme: Theme): string => copy[locale].themes[theme];
