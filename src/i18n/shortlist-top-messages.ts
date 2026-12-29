import type { Locale } from "@/i18n";
import type { Theme } from "@/universe/themes";

const copy = {
  en: {
    title: "Highest ranked by the rules",
    intro: "The first {n} of {kept} names follow the published screening rules. Names in themes above the {cap}% model portfolio cap come after the others.",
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
    lensWiden: "The names here would broaden the model portfolio with {themes}.",
    lensNoOver: "No named theme in the model portfolio is above {cap}%.",
    lensMissing: "No model portfolio snapshot is stored, so the shortlist order is shown unchanged.",
    lensSourcePublic: "From the public model portfolio of {date}. Weights are rounded to whole percent and position sizes are not shown. Not personal investment advice.",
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
    title: "Najvyššie umiestnené akcie podľa pravidiel",
    intro: "Zobrazené firmy: {n} z {kept}. Poradie určujú zverejnené pravidlá. Firmy z tém, ktoré v modelovom portfóliu prekračujú limit {cap} %, nasledujú až za ostatnými.",
    columns: { rank: "Poradie", ticker: "Ticker", company: "Skóre firmy", companyShort: "Firma", technical: "Technické skóre", technicalShort: "Technické", theme: "Téma", notes: "Poznámky" },
    dataCoverage: "Údaje {n}/10",
    technicalCoverage: "Technické údaje {n}/10",
    themeOverCap: "Nad limitom {cap} % modelového portfólia",
    sectorOverCap: "{sector}: nad limitom {cap} % na sektor",
    placedByLens: "Zaradené za ostatné firmy: téma nad limitom {cap} % modelového portfólia",
    lensTitle: "Porovnanie s modelovým portfóliom",
    lensLine: "Modelové portfólio: {themes}.",
    lensOtherWeights: "Ďalšie zobrazené témy v modelovom portfóliu: {themes}.",
    lensOverSectors: "Sektory nad limitom modelového portfólia: {sectors}.",
    lensWiden: "Tieto firmy by modelové portfólio rozšírili o témy: {themes}.",
    lensNoOver: "Žiadna konkrétna téma v modelovom portfóliu neprekračuje {cap} %.",
    lensMissing: "Modelové portfólio nie je k dispozícii, preto sa poradie užšieho výberu nemení.",
    lensSourcePublic: "Podľa verejného modelového portfólia, stav k {date}. Váhy sú zaokrúhlené na celé percentá, veľkosti pozícií neuvádzame. Nejde o osobné investičné poradenstvo.",
    lensSourceOwner: "Podľa portfólia v IBKR, stav k {date}, presné váhy.",
    fullShortlist: "Celý užší výber ({count})",
    allSetup: "Všetky firmy v stave „{state}“ ({count})",
    more: "Otvoriť celý užší výber",
    empty: "V užšom výbere dnes nezostala žiadna firma v stave „{state}“.",
    themes: {
      "ai-semis": "AI a polovodiče", "cloud-software": "Cloud a softvér", cybersecurity: "Kybernetická bezpečnosť", robotics: "Robotika a automatizácia",
      healthcare: "Zdravotníctvo a biotechnológie", fintech: "Fintech", "energy-ev": "Energetika a elektromobily", industrials: "Priemysel", consumer: "Spotrebný tovar", other: "Ostatné",
      unknown: "Neznáma téma",
    } satisfies Record<Theme, string>,
  },
} as const;

export type ShortlistTopMessages = (typeof copy)["en"];
export const getShortlistTopMessages = (locale: Locale): ShortlistTopMessages => copy[locale] as unknown as ShortlistTopMessages;
export const themeLabel = (locale: Locale, theme: Theme): string => copy[locale].themes[theme];
