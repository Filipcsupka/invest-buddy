import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { tickerDecision } from "./ticker-decision";
import type { ScoreResult } from "./types";
import type { Signal } from "./signals";
import { CORE_RULES } from "./display-score";
import { decisionSentence, decisionSummary, verdictLabel } from "../i18n/ticker-decision";
import { tickerSeoText } from "../seo/ticker-text";
import { toRow } from "../components/view-model";
import { DecisionPanel } from "../components/decision-panel";
import { ScoreStrip } from "../components/score-strip";
import { TickerSeoSummary } from "../components/ticker-seo-summary";

const hits = CORE_RULES.map((rule) => ({ id: rule.id, label: rule.id, points: rule.points, matched: ["revenue-acceleration", "earnings", "above-ma", "uptrend", "green-volume"].includes(rule.id), detail: "" }));
const result = (over: Partial<ScoreResult> = {}) => ({ ticker: "SNOW", asOf: "2026-12-02", state: "Watch", total: 15, evidencedMax: 25, ruleHits: [...hits, { id: "catalyst", label: "catalyst", points: 2, matched: false, detail: "" }], invalidReasons: [], rejectionReasons: [], trendReasons: [], consensusValues: {}, ...over }) as ScoreResult;
const drawdownHits = [
  { id: "drawdown-size", points: 0, matched: true, metrics: { drop52: 22, drop63: 18 } },
  { id: "drawdown-relative", points: 0, matched: true, metrics: { excess52: 8, excess63: 7, benchmark52: "sector", benchmark63: "SPY" } },
  { id: "drawdown-fundamentals", points: 0, matched: true, metrics: { revenueKnown: true, positives: 2, confirmedFields: 3 } },
  { id: "drawdown-stabilised", points: 0, matched: true, metrics: { higherLow: true, aboveMa20: 2 } },
];
const signal = (action: Signal["action"], ruleHits = drawdownHits, over: Partial<Signal> = {}) => ({ symbol: "SNOW", asOf: "2026-12-02", action, sizeTier: "NONE", amountMinEur: 0, amountMaxEur: 0, ratings: { company: "Good", entry: "Good", catalyst: "Neutral" }, points: { company: 4, entry: 5, catalyst: 0 }, unconfirmed: false, carriedFrom: null, confirmedFields: ["revenueDeclining", "epsBeat", "guidanceRaised"], reasons: [], ruleHits, ownerNotes: [], ruleConfigVersion: "2026-12-02.1", ...over }) as Signal & { asOf: string };

describe("current ticker decision", () => {
  it("projects a qualifying drawdown Buy with its score and coverage checks", () => {
    const decision = tickerDecision(result(), signal("ADD"), false);
    expect(decision).toMatchObject({ verdict: "buy", path: "drawdown", coreMet: 5 });
    expect(decision.score.percent).toBeCloseTo(65.2, 1);
    expect(decision.drawdown.state).toBe("met");
  });

  it("derives coverage from legacy rule hits when the stored maximum is absent", () => {
    const base = result();
    const ruleHits = base.ruleHits.map((hit) => ["accumulation", "dip", "rotation"].includes(hit.id) ? { ...hit, matched: false, unknown: true } : hit);
    const decision = tickerDecision(result({ total: 12, evidencedMax: undefined, ruleHits }), signal("ADD"), false);
    expect(decision).toMatchObject({ verdict: "buy", path: "drawdown" });
    expect(decision.drawdown.state).toBe("met");
    expect(decision.drawdown.checks.find((check) => check.id === "data-coverage")?.metrics?.evidenced).toBe(9);
  });

  it.each(["data-strength", "data-coverage"])("shows the failed %s gate", (failed) => {
    const ruleHits = result().ruleHits.map((hit) => hit.id === "earnings" ? { ...hit, matched: false, unknown: failed === "data-coverage" } : hit);
    const decision = tickerDecision(result({ ruleHits }), signal("WATCH"), false);
    expect(decision.verdict).toBe("watch");
    expect(decision.drawdown.state).toBe("not-met");
    expect(decision.drawdown.checks.find((check) => check.id === failed)?.state).toBe("not-met");
    const html = renderToStaticMarkup(createElement(DecisionPanel, { locale: "en", decision }));
    expect(html).toContain('data-path="drawdown" data-check="not-met"');
  });

  it.each([
    ["START_POSITION", false, "buy", "trend"],
    ["HOLD", true, "hold", null],
    ["THESIS_BROKEN", true, "thesis-broken", null],
    ["WATCH", false, "watch", null],
  ] as const)("projects %s for held=%s", (action, held, verdict, path) => {
    expect(tickerDecision(result(), signal(action, []), held)).toMatchObject({ verdict, path });
  });

  it("uses insufficient data for invalid, absent and mismatched evidence", () => {
    expect(tickerDecision(result({ state: "Insufficient/invalid data" }), signal("ADD"), false).verdict).toBe("insufficient");
    expect(tickerDecision(result(), null, false).reason).toBe("missing-signal");
    expect(tickerDecision(result(), { ...signal("ADD"), asOf: "2026-12-01" }, false).reason).toBe("date-mismatch");
  });

  it("keeps a missing benchmark distinct from a failed relative check", () => {
    const relative = { ...drawdownHits[1], matched: false, unknown: true };
    const decision = tickerDecision(result(), signal("WATCH", [drawdownHits[0], relative, ...drawdownHits.slice(2)]), false);
    expect(decision.verdict).toBe("watch");
    expect(decision.reason).toBe("missing-benchmark");
    expect(decision.drawdown.checks[1].state).toBe("no-data");
  });

  it("uses the collect-only summary only when the extended name has no current signal", () => {
    const score = result();
    const instrument = { ticker: "SNOW", name: "Snowflake", sector: "Technology", tier: null, source: "guide", list: "extended" } as const;
    const row = toRow("en", { instrument, result: score }, null, false);
    const html = renderToStaticMarkup(createElement(TickerSeoSummary, { locale: "en", ...instrument, result: score, decision: row.decision, noSignal: row.noSignal }));
    expect(html).toContain("SNOW: No signal yet (collect-only list).");
    expect(row.statusAria).toContain("No signal yet (collect-only list)");
    expect(toRow("en", { instrument, result: score }, signal("WATCH", []), false)).toMatchObject({ noSignal: false, stateLabel: "Watch" });
  });

  it.each([["en", "on"], ["en", "off"], ["sk", "on"], ["sk", "off"]] as const)("uses one verdict on company, stocks, dashboard and SEO for %s with advice %s", (locale, advice) => {
    const previous = process.env.ADVICE_OUTPUT;
    process.env.ADVICE_OUTPUT = advice;
    const score = result();
    const current = signal("ADD");
    const decision = tickerDecision(score, current, false);
    const sentence = decisionSentence(locale, decision);
    const seo = tickerSeoText(locale, score.ticker, "Snowflake", score, decision);
    const row = toRow(locale, { instrument: { ticker: "SNOW", name: "Snowflake", sector: "Technology", tier: null, source: "guide" }, result: score }, current, false);
    expect(seo?.description).toBe(sentence);
    expect(seo?.summary).toBe(decisionSummary(locale, decision));
    expect(seo?.summary).not.toMatch(/\d/);
    expect(row.decision?.verdict).toBe(decision.verdict);
    expect(row.decisionSentence).toBe(sentence);
    const label = verdictLabel(locale, "buy", advice === "on");
    expect(row.stateLabel).toContain(label);
    expect(renderToStaticMarkup(createElement(DecisionPanel, { locale, decision }))).toContain(label);
    expect(renderToStaticMarkup(createElement(ScoreStrip, { locale, rows: [row] }))).toContain(row.stateLabel);
    expect(verdictLabel(locale, "buy", false)).not.toBe(verdictLabel(locale, "buy", true));
    if (previous === undefined) delete process.env.ADVICE_OUTPUT; else process.env.ADVICE_OUTPUT = previous;
  });
});
