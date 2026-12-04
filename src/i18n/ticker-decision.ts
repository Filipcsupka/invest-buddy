import type { Locale } from "./index";
import type { TickerDecision, Verdict, EntryPath, CheckState, DecisionReason } from "../engine/ticker-decision";

const words = {
  en: {
    verdict: { buy: "Buy", watch: "Watch", hold: "Hold", "thesis-broken": "Thesis broken", insufficient: "Insufficient data" },
    conditions: "Conditions met",
    path: { trend: "Trend setup", drawdown: "Drawdown entry" },
    check: { met: "Met", "not-met": "Not met", "no-data": "No data" },
    reason: { "invalid-score": "invalid score data", "missing-signal": "no current signal", "date-mismatch": "score and signal dates differ", rejection: "a rejection rule applies", "missing-confirmation": "confirmed fields are missing", "missing-benchmark": "the sector or SPY comparison is missing", "trend-break": "the long-term trend is broken", "fundamental-damage": "confirmed fundamental damage", "entry-check": "an entry check does not pass" },
    damage: { "guidance-cut": "a guidance cut", "revenue-decline": "declining revenue", "story-change": "a change in the company story", "rejection-rule": "a rejection rule" },
    decision: "Decision", held: "Held position status", trendBreak: "Trend break", damageLabel: "Fundamental damage", core: "Core rule score", coreMet: "Core rules met", data: "Data for", points: "evidenced points", bonus: "Catalyst is a separate bonus. Core rules have different weights.",
    checks: { "data-strength": "Company data at least 6/10", "data-coverage": "Company data coverage at least 8/10", "technical-core": "Core Technical points at least 5/10", company: "Company rating at least Strong", entry: "Entry rating at least Good", confirmed: "At least two confirmed key fields", "add-share": "Add: 15/25 share of evidenced points", "start-share": "Start: 18/25 share and 20/25 coverage", trend: "Trend requirement", "drawdown-size": "20% over 52 weeks or 15% over 63 sessions", "drawdown-relative": "Within ten percentage points of sector or SPY", "drawdown-fundamentals": "Confirmed revenue and two fresh positives", "drawdown-stabilised": "Stabilisation", "drawdown-coverage": "Data for at least 20/25 Guide points" },
  },
  sk: {
    verdict: { buy: "Kúpiť", watch: "Sledovať", hold: "Držať", "thesis-broken": "Téza porušená", insufficient: "Nedostatok údajov" },
    conditions: "Podmienky splnené",
    path: { trend: "Trendové nastavenie", drawdown: "Vstup po poklese" },
    check: { met: "Splnené", "not-met": "Nesplnené", "no-data": "Bez údajov" },
    reason: { "invalid-score": "neplatné údaje skóre", "missing-signal": "chýba aktuálny signál", "date-mismatch": "dátumy skóre a signálu sa líšia", rejection: "platí vylučovacie pravidlo", "missing-confirmation": "chýbajú potvrdené údaje", "missing-benchmark": "chýba porovnanie so sektorom alebo SPY", "trend-break": "dlhodobý trend je prerušený", "fundamental-damage": "potvrdené poškodenie fundamentov", "entry-check": "vstupná kontrola neprešla" },
    damage: { "guidance-cut": "znížený výhľad", "revenue-decline": "klesajúce tržby", "story-change": "zmena príbehu spoločnosti", "rejection-rule": "vylučovacie pravidlo" },
    decision: "Rozhodnutie", held: "Stav držanej pozície", trendBreak: "Prerušenie trendu", damageLabel: "Poškodenie fundamentov", core: "Skóre hlavných pravidiel", coreMet: "Splnené hlavné pravidlá", data: "Údaje pre", points: "doložených bodov", bonus: "Katalyzátor je samostatný bonus. Hlavné pravidlá majú rôzne váhy.",
    checks: { "data-strength": "Údaje o firme aspoň 6/10", "data-coverage": "Pokrytie údajov o firme aspoň 8/10", "technical-core": "Technické body aspoň 5/10", company: "Hodnotenie fundamentov aspoň Silné", entry: "Hodnotenie vstupu aspoň Dobré", confirmed: "Aspoň dve potvrdené kľúčové polia", "add-share": "Prikúpenie: podiel 15/25 doložených bodov", "start-share": "Začiatok: podiel 18/25 a pokrytie 20/25", trend: "Kontrola trendu", "drawdown-size": "20 % za 52 týždňov alebo 15 % za 63 obchodných dní", "drawdown-relative": "Do desiatich percentuálnych bodov voči sektoru alebo SPY", "drawdown-fundamentals": "Potvrdené tržby a dve čerstvé pozitívne zistenia", "drawdown-stabilised": "Stabilizácia", "drawdown-coverage": "Údaje pre aspoň 20/25 bodov príručky" },
  },
} as const;

export const decisionWords = (locale: Locale) => words[locale];
export const verdictLabel = (locale: Locale, verdict: Verdict, adviceOutput: boolean) => verdict === "buy" && !adviceOutput ? words[locale].conditions : words[locale].verdict[verdict];
export const pathLabel = (locale: Locale, path: EntryPath) => words[locale].path[path];
export const checkLabel = (locale: Locale, state: CheckState) => words[locale].check[state];
export const reasonLabel = (locale: Locale, reason: DecisionReason) => words[locale].reason[reason];

export function decisionSentence(locale: Locale, decision: TickerDecision): string {
  const ticker = decision.ticker;
  const w = words[locale];
  if (decision.verdict === "insufficient") return locale === "sk" ? `${ticker} nemá dosť platných údajov na aktuálny záver: ${w.reason[decision.reason]}.` : `${ticker} lacks valid evidence for a current verdict: ${w.reason[decision.reason]}.`;
  if (decision.verdict === "thesis-broken") return locale === "sk" ? `${ticker} je v porovnávacom portfóliu; tézu porušuje ${w.damage[decision.damage as keyof typeof w.damage] ?? w.reason[decision.reason]}. Skóre bodov toto rozhodnutie neprehlasuje.` : `${ticker} is in the benchmark portfolio; ${w.damage[decision.damage as keyof typeof w.damage] ?? w.reason[decision.reason]} breaks the thesis. Its point score does not override this result.`;
  if (decision.verdict === "hold") return decision.reason === "trend-break" ? locale === "sk" ? `${ticker} je v porovnávacom portfóliu; trend je prerušený, fundamenty sú bez potvrdeného poškodenia a podmienky nového vstupu nie sú splnené.` : `${ticker} is in the benchmark portfolio; its trend is broken, confirmed fundamental damage is absent, and no new entry path passes.` : locale === "sk" ? `${ticker} je v porovnávacom portfóliu; podmienky nového vstupu nie sú splnené a potvrdené poškodenie fundamentov chýba.` : `${ticker} is in the benchmark portfolio; no new entry path passes and confirmed fundamental damage is absent.`;
  if (decision.verdict === "watch") return locale === "sk" ? `${ticker} teraz nespĺňa vstup: ${w.reason[decision.reason]}; chýbajúce údaje sú označené osobitne.` : `${ticker} does not meet an entry path now: ${w.reason[decision.reason]}; missing evidence is shown separately.`;
  if (decision.path === "trend") return locale === "sk" ? `${ticker} spĺňa trendový vstup: silné údaje o firme, pokrytie aspoň 8/10, technické body aspoň 5/10 a vstupné kontroly.` : `${ticker} meets ordinary trend entry: strong company data, at least 8/10 coverage, at least 5/10 Technical points and entry checks.`;
  const size = decision.drawdown.checks.find((check) => check.id === "drawdown-size")?.metrics;
  const relative = decision.drawdown.checks.find((check) => check.id === "drawdown-relative")?.metrics;
  const fundamentals = decision.drawdown.checks.find((check) => check.id === "drawdown-fundamentals")?.metrics;
  const use52 = typeof size?.drop52 === "number" && size.drop52 >= 20 && typeof relative?.excess52 === "number" && relative.excess52 <= 10;
  const drop = use52 ? size?.drop52 : size?.drop63;
  const excess = use52 ? relative?.excess52 : relative?.excess63;
  const benchmark = use52 ? relative?.benchmark52 : relative?.benchmark63;
  const window = use52 ? locale === "sk" ? "52 týždňov" : "52 weeks" : locale === "sk" ? "63 obchodných dní" : "63 sessions";
  const values = [drop, excess, fundamentals?.positives];
  if (values.some((value) => typeof value !== "number") || !benchmark) return locale === "sk" ? `${ticker} spĺňa vstup po poklese: potvrdené tržby, čerstvé pozitívne zistenia a stabilizácia spĺňajú kontroly.` : `${ticker} meets the drawdown entry: confirmed revenue, fresh positive findings and stabilisation pass the checks.`;
  const number = (value: number | boolean | string | null | undefined) => Number(value).toLocaleString(locale === "sk" ? "sk-SK" : "en-US", { maximumFractionDigits: 1 });
  const comparator = benchmark === "sector" ? locale === "sk" ? "sektoru" : "sector" : "SPY";
  return locale === "sk" ? `${ticker} spĺňa vstup po poklese: cena klesla o ${number(drop)} % za ${window}, voči ${comparator} je rozdiel ${number(excess)} p. b.; potvrdené tržby, ${number(fundamentals?.positives)} čerstvé pozitívne zistenia a stabilizácia spĺňajú kontroly.` : `${ticker} meets the drawdown entry: its ${window} drop is ${number(drop)}%, ${number(excess)} percentage points beyond ${comparator}; confirmed revenue, ${number(fundamentals?.positives)} fresh positive findings and stabilisation pass the checks.`;
}
