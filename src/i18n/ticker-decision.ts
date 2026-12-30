import type { Locale } from "./index";
import type { TickerDecision, Verdict, EntryPath, CheckState, DecisionReason } from "../engine/ticker-decision";

const words = {
  en: {
    verdict: { buy: "Buy", watch: "Watch", hold: "Hold", "thesis-broken": "Thesis broken", insufficient: "Insufficient data" },
    conditions: "Conditions met",
    noSignal: "No signal yet (collect-only list)",
    showAllChecks: "Show all checks",
    path: { trend: "Trend setup", drawdown: "Drawdown entry" },
    check: { met: "Met", "not-met": "Not met", "no-data": "No data" },
    reason: { "invalid-score": "invalid score data", "missing-signal": "no current signal", "date-mismatch": "score and signal dates differ", rejection: "a rejection rule applies", "missing-confirmation": "confirmed fields are missing", "missing-benchmark": "the sector or SPY comparison is missing", "trend-break": "the long-term trend is broken", "fundamental-damage": "confirmed fundamental damage", "entry-check": "an entry check does not pass" },
    damage: { "guidance-cut": "a guidance cut", "revenue-decline": "declining revenue", "story-change": "a change in the company story", "rejection-rule": "a rejection rule" },
    decision: "Decision", held: "Held position status", trendBreak: "Trend break", damageLabel: "Fundamental damage", core: "Core rule score", coreMet: "Core rules met", data: "Data for", points: "evidenced points", bonus: "Catalyst is a separate bonus. Core rules have different weights.",
    checks: { "data-strength": "Company data at least 6/10", "data-coverage": "Company data coverage at least 8/10", "technical-core": "Core Technical points at least 5/10", company: "Company rating at least Strong", entry: "Entry rating at least Good", confirmed: "At least two confirmed key fields", "add-share": "Add: 15/25 share of evidenced points", "start-share": "Start: 18/25 share and 20/25 coverage", trend: "Trend requirement", "drawdown-size": "20% over 52 weeks or 15% over 63 sessions", "drawdown-relative": "Within ten percentage points of sector or SPY", "drawdown-fundamentals": "Confirmed revenue and two current positive findings", "drawdown-stabilised": "Stabilisation", "drawdown-coverage": "Data for at least 20/25 Guide points" },
  },
  sk: {
    verdict: { buy: "Kúpiť", watch: "Sledovať", hold: "Držať", "thesis-broken": "Téza neplatí", insufficient: "Nedostatok údajov" },
    conditions: "Podmienky splnené",
    noSignal: "Zatiaľ bez signálu (iba zber údajov)",
    showAllChecks: "Zobraziť všetky kontroly",
    path: { trend: "Vstup v trende", drawdown: "Vstup po poklese" },
    check: { met: "Splnené", "not-met": "Nesplnené", "no-data": "Bez údajov" },
    reason: { "invalid-score": "neplatné údaje pre skóre", "missing-signal": "chýba aktuálny signál", "date-mismatch": "dátumy skóre a signálu sa nezhodujú", rejection: "platí vylučujúce pravidlo", "missing-confirmation": "chýbajú potvrdené údaje", "missing-benchmark": "chýba porovnanie so sektorom alebo SPY", "trend-break": "dlhodobý trend je prerušený", "fundamental-damage": "potvrdené zhoršenie fundamentov", "entry-check": "niektorá vstupná kontrola nie je splnená" },
    damage: { "guidance-cut": "znížený výhľad", "revenue-decline": "klesajúce tržby", "story-change": "zmena investičného príbehu firmy", "rejection-rule": "vylučujúce pravidlo" },
    decision: "Vyhodnotenie", held: "Stav pozície v portfóliu", trendBreak: "Prerušenie trendu", damageLabel: "Zhoršenie fundamentov", core: "Skóre základných pravidiel", coreMet: "Splnené základné pravidlá", data: "Údaje pre", points: "hodnotených bodov", bonus: "Katalyzátor je samostatný bonus. Základné pravidlá majú rôzne váhy.",
    checks: { "data-strength": "Údaje o firme aspoň 6/10", "data-coverage": "Údaje o firme dostupné aspoň pre 8/10 bodov", "technical-core": "Technické skóre aspoň 5/10", company: "Hodnotenie firmy aspoň „Silné“", entry: "Hodnotenie vstupu aspoň „Dobré“", confirmed: "Aspoň dva potvrdené kľúčové údaje", "add-share": "Navýšenie pozície: podiel 15/25 z hodnotených bodov", "start-share": "Nová pozícia: podiel 18/25 a údaje pre 20/25 bodov", trend: "Podmienka trendu", "drawdown-size": "Pokles od maxima aspoň o 20 % za 52 týždňov alebo aspoň o 15 % za 63 obchodných dní", "drawdown-relative": "Rozdiel oproti sektoru alebo SPY do desiatich percentuálnych bodov", "drawdown-fundamentals": "Potvrdené tržby a dve aktuálne priaznivé zistenia", "drawdown-stabilised": "Stabilizácia ceny", "drawdown-coverage": "Údaje aspoň pre 20/25 bodov celkového skóre" },
  },
} as const;

export const decisionWords = (locale: Locale) => words[locale];
export const verdictLabel = (locale: Locale, verdict: Verdict, adviceOutput: boolean) => verdict === "buy" && !adviceOutput ? words[locale].conditions : words[locale].verdict[verdict];
export const verdictText = (locale: Locale, decision: Pick<TickerDecision, "verdict">, noSignal: boolean, adviceOutput: boolean) => noSignal ? words[locale].noSignal : verdictLabel(locale, decision.verdict, adviceOutput);
export const pathLabel = (locale: Locale, path: EntryPath) => words[locale].path[path];
export const checkLabel = (locale: Locale, state: CheckState) => words[locale].check[state];
export const reasonLabel = (locale: Locale, reason: DecisionReason) => words[locale].reason[reason];

export function decisionSummary(locale: Locale, decision: TickerDecision, noSignal = false): string {
  if (noSignal || decision.path !== "drawdown") return decisionSentence(locale, decision, noSignal);
  return locale === "sk" ? `${decision.ticker} spĺňa podmienky vstupu po poklese.` : `${decision.ticker} meets the drawdown entry.`;
}

export function decisionSentence(locale: Locale, decision: TickerDecision, noSignal = false): string {
  const ticker = decision.ticker;
  const w = words[locale];
  if (noSignal) return `${ticker}: ${verdictText(locale, decision, noSignal, false)}.`;
  if (decision.verdict === "insufficient") return locale === "sk" ? `${ticker} nemá dosť platných údajov na aktuálne vyhodnotenie: ${w.reason[decision.reason]}.` : `${ticker} lacks valid evidence for a current verdict: ${w.reason[decision.reason]}.`;
  if (decision.verdict === "thesis-broken") return locale === "sk" ? `${ticker} je v referenčnom portfóliu. Investičná téza neplatí, dôvod: ${w.damage[decision.damage as keyof typeof w.damage] ?? w.reason[decision.reason]}. Bodové skóre na tom nič nemení.` : `${ticker} is in the benchmark portfolio; ${w.damage[decision.damage as keyof typeof w.damage] ?? w.reason[decision.reason]} breaks the thesis. Its point score does not override this result.`;
  if (decision.verdict === "hold") return decision.reason === "trend-break" ? locale === "sk" ? `${ticker} je v referenčnom portfóliu. Trend je prerušený, zhoršenie fundamentov nie je potvrdené a podmienky nového vstupu nie sú splnené.` : `${ticker} is in the benchmark portfolio. Its trend is broken, fundamental damage is not confirmed and no new entry path passes.` : locale === "sk" ? `${ticker} je v referenčnom portfóliu. Podmienky nového vstupu nie sú splnené a zhoršenie fundamentov nie je potvrdené.` : `${ticker} is in the benchmark portfolio. No new entry path passes and fundamental damage is not confirmed.`;
  if (decision.verdict === "watch") return locale === "sk" ? `${ticker} teraz nespĺňa podmienky vstupu: ${w.reason[decision.reason]}. Chýbajúce údaje sú uvedené samostatne.` : `${ticker} does not meet an entry path now: ${w.reason[decision.reason]}. Missing evidence is shown separately.`;
  if (decision.path === "trend") return locale === "sk" ? `${ticker} spĺňa podmienky vstupu v trende: dostatočné skóre údajov o firme, údaje dostupné aspoň pre 8/10 bodov, technické skóre aspoň 5/10 a splnené vstupné kontroly.` : `${ticker} meets the trend setup: a sufficient company data score, at least 8/10 coverage, at least 5/10 Technical points and passing entry checks.`;
  const size = decision.drawdown.checks.find((check) => check.id === "drawdown-size")?.metrics;
  const relative = decision.drawdown.checks.find((check) => check.id === "drawdown-relative")?.metrics;
  const fundamentals = decision.drawdown.checks.find((check) => check.id === "drawdown-fundamentals")?.metrics;
  const use52 = typeof size?.drop52 === "number" && size.drop52 >= 20 && typeof relative?.excess52 === "number" && relative.excess52 <= 10;
  const drop = use52 ? size?.drop52 : size?.drop63;
  const excess = use52 ? relative?.excess52 : relative?.excess63;
  const benchmark = use52 ? relative?.benchmark52 : relative?.benchmark63;
  const window = use52 ? locale === "sk" ? "52 týždňov" : "52 weeks" : locale === "sk" ? "63 obchodných dní" : "63 sessions";
  const values = [drop, excess, fundamentals?.positives];
  if (values.some((value) => typeof value !== "number") || !benchmark) return locale === "sk" ? `${ticker} spĺňa podmienky vstupu po poklese: tržby sú potvrdené, priaznivé zistenia sú aktuálne a cena sa stabilizovala.` : `${ticker} meets the drawdown entry: revenue is confirmed, the positive findings are current and the price has stabilised.`;
  const number = (value: number | boolean | string | null | undefined) => Number(value).toLocaleString(locale === "sk" ? "sk-SK" : "en-US", { maximumFractionDigits: 1 });
  const comparator = benchmark === "sector" ? locale === "sk" ? "sektoru" : "the sector" : "SPY";
  return locale === "sk" ? `${ticker} spĺňa podmienky vstupu po poklese: cena klesla o ${number(drop)} % od maxima za ${window}, rozdiel oproti ${comparator} je ${number(excess)} p. b. Tržby sú potvrdené a cena sa stabilizovala. Počet aktuálnych priaznivých zistení: ${number(fundamentals?.positives)}.` : `${ticker} meets the drawdown entry: the price is down ${number(drop)}% from its high over ${window}, ${number(excess)} percentage points more than ${comparator}. Revenue is confirmed and the price has stabilised. Current positive findings: ${number(fundamentals?.positives)}.`;
}
