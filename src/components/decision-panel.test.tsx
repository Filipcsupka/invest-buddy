import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { tickerDecision, type DecisionCheck, type TickerDecision } from "@/engine/ticker-decision";
import { CORE_RULES } from "@/engine/display-score";
import type { Signal } from "@/engine/signals";
import { decisionWords } from "@/i18n/ticker-decision";
import { DecisionPanel } from "./decision-panel";

const locales = ["en", "sk"] as const;
const shared: DecisionCheck[] = [{ id: "data-strength", state: "met" }, { id: "data-coverage", state: "not-met" }];
const decisionWith = (over: Partial<TickerDecision> = {}): TickerDecision => ({
  ...tickerDecision(null, null, false),
  ticker: "SNOW",
  verdict: "watch",
  reason: "entry-check",
  trend: { state: "not-met", checks: [{ id: "company", state: "met" }, { id: "entry", state: "no-data" }, ...shared, { id: "technical-core", state: "not-met" }, { id: "trend", state: "met" }] },
  drawdown: { state: "not-met", checks: [{ id: "drawdown-size", state: "not-met" }, { id: "drawdown-relative", state: "no-data" }, { id: "drawdown-fundamentals", state: "met" }, { id: "drawdown-stabilised", state: "met" }, ...shared] },
  ...over,
});
const drawdownBuy = tickerDecision(
  { ticker: "SNOW", asOf: "2026-12-02", state: "Watch", total: 15, evidencedMax: 25, invalidReasons: [], consensusValues: {}, ruleHits: CORE_RULES.map((rule) => ({ id: rule.id, label: rule.id, points: rule.points, matched: ["revenue-acceleration", "earnings"].includes(rule.id), detail: "" })) },
  { symbol: "SNOW", asOf: "2026-12-02", action: "ADD", ratings: { company: "Good", entry: "Good", catalyst: "Neutral" }, unconfirmed: false, confirmedFields: ["revenueDeclining", "epsBeat", "guidanceRaised"], trendBroken: false, ruleHits: ["drawdown-size", "drawdown-relative", "drawdown-fundamentals", "drawdown-stabilised"].map((id) => ({ id, points: 0, matched: true })) } as unknown as Signal & { asOf: string },
  false,
);
const drawdownRows = [
  { id: "drawdown-size", name: "Size row", value: "size-value" },
  { id: "drawdown-relative", name: "Relative row", value: "relative-value" },
  { id: "drawdown-revenue", name: "Revenue row", value: "revenue-value" },
  { id: "drawdown-positives", name: "Positives row", value: "positives-value" },
  { id: "drawdown-stabilised", name: "Stable row", value: "stable-value" },
];

it.each(locales)("prints a %s decision bullet label once", (locale) => {
  const decision = tickerDecision(null, null, false);
  decision.trend.checks = [];
  decision.drawdown.checks = [{ id: "data-strength", state: "not-met" }];
  const name = locale === "sk" ? "Údaje o firme aspoň 6/10" : "Company data at least 6/10";
  const html = renderToStaticMarkup(<DecisionPanel locale={locale} decision={decision} drawdownRows={[{ id: "data-strength", name, value: "3/10" }]} />);
  expect(html).toContain(`${name}: ${locale === "sk" ? "Nesplnené" : "Not met"} (3/10)`);
  expect(html.split(name)).toHaveLength(2);
});

describe.each(locales)("check order (%s)", (locale) => {
  const { checks: names, showAllChecks } = decisionWords(locale);
  const render = (decision: TickerDecision) => {
    const html = renderToStaticMarkup(<DecisionPanel locale={locale} decision={decision} drawdownRows={drawdownRows} />);
    const [visible, folded = ""] = html.split("<details");
    const order = (part: string) => [...part.matchAll(/<li data-check="[^"]*">([^<]*)/g)].map((match) => Object.entries(names).find(([, name]) => match[1].startsWith(`${name}: `))?.[0]);
    return { html, folded, visibleIds: order(visible), foldedIds: order(folded) };
  };

  it("shows failed then no-data checks of the trend path and folds the rest behind the toggle", () => {
    const { html, folded, visibleIds, foldedIds } = render(decisionWith());
    expect(visibleIds).toEqual(["data-coverage", "technical-core", "entry"]);
    expect(foldedIds).toEqual(["company", "data-strength", "trend", "drawdown-size", "drawdown-relative", "drawdown-fundamentals", "drawdown-stabilised"]);
    expect(folded).toContain(`<summary>${showAllChecks}</summary>`);
    expect(folded).not.toMatch(/^[^>]*\bopen\b/);
    expect(html.split(showAllChecks)).toHaveLength(2);
    expect(html.indexOf('data-path="trend"')).toBeLessThan(html.indexOf('data-path="drawdown"'));
    for (const { value } of drawdownRows) expect(html.split(value)).toHaveLength(2);
  });

  it("leads with the drawdown path when it is the active one", () => {
    const { html, visibleIds, foldedIds } = render(decisionWith({ verdict: "buy", path: "drawdown" }));
    expect(visibleIds).toEqual(["drawdown-size", "data-coverage", "drawdown-relative"]);
    expect(foldedIds).toEqual(["drawdown-fundamentals", "drawdown-stabilised", "data-strength", "company", "entry", "technical-core", "trend"]);
    expect(html.indexOf('data-path="drawdown"')).toBeLessThan(html.indexOf('data-path="trend"'));
    for (const { value } of drawdownRows) expect(html.split(value)).toHaveLength(2);
  });

  it("folds every passed check of a qualifying drawdown Buy", () => {
    const { html, folded, visibleIds, foldedIds } = render(drawdownBuy);
    expect(drawdownBuy).toMatchObject({ verdict: "buy", path: "drawdown", drawdown: { state: "met" } });
    expect(visibleIds).toEqual([]);
    expect(foldedIds.slice(0, 6)).toEqual(["drawdown-size", "drawdown-relative", "drawdown-fundamentals", "drawdown-stabilised", "data-strength", "data-coverage"]);
    expect(html).toMatch(new RegExp(`<details class="disclosure-block" data-all-checks=""><summary>${showAllChecks}</summary>`));
    for (const { value } of drawdownRows) {
      expect(html.split(value)).toHaveLength(2);
      expect(folded).toContain(value);
    }
  });

  it("names a collect-only list instead of the verdict", () => {
    const { noSignal, verdict } = decisionWords(locale);
    const html = renderToStaticMarkup(<DecisionPanel locale={locale} decision={{ ...tickerDecision(null, null, false), ticker: "SNOW" }} noSignal />);
    expect(html).toContain(`: ${noSignal}</h2>`);
    expect(html.split(noSignal)).toHaveLength(2);
    expect(html).not.toContain(verdict.insufficient);
  });
});
