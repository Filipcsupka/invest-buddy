import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SCORE_STRIP_LIMIT, ScoreStrip } from "./score-strip";
import { heldWithoutBuy, withCurrentSignal, type ScreenRow } from "./view-model";
import type { DualScore } from "@/engine/dual-score";
import type { Signal } from "@/engine/signals";
import { dualAssessment } from "@/i18n/dual-score";

const row = (n: number, percent: number | null): ScreenRow => ({ ticker: `T${n}`, state: percent === null ? "insufficient" : "watch", stateLabel: "Watch", percent, percentLabel: percent === null ? null : `${percent}%` }) as ScreenRow;

it.each(["en", "sk"] as const)("shows the top scored names as company links and nothing else (%s)", (locale) => {
  const rows = [...Array.from({ length: 20 }, (_, i) => row(i, 90 - i)), row(99, null)];
  const html = renderToStaticMarkup(<ScoreStrip locale={locale} rows={rows} />);
  expect(html.match(/<li>/g)).toHaveLength(SCORE_STRIP_LIMIT);
  expect(html).toContain(`href="/${locale}/company/T0"`);
  expect(html).not.toContain("T12");
  expect(html).not.toContain("T99");
  expect(html).toContain("21");
});

it("renders nothing when no name has a score", () => {
  expect(renderToStaticMarkup(<ScoreStrip locale="en" rows={[row(1, null)]} />)).toBe("");
});

it.each(["en", "sk"] as const)("shows the card anatomy without a sentence or an unlabelled percent in a %s tile", (locale) => {
  const scores = { data: { earned: 7, evidenced: 8, percent: 70 }, technical: { earned: 6, evidenced: 9, percent: 60 } } as DualScore;
  const html = renderToStaticMarkup(<ScoreStrip locale={locale} rows={[{ ...row(1, 80), name: "Test Co", scores }]} held={new Set(["T1"])} />);
  const tile = html.match(/<a [\s\S]*?<\/a>/)?.[0] ?? "";
  const visible = tile.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  expect(visible).toBe(locale === "sk" ? "T1 Test Co V portfóliu Watch Firma 7/10 Technika 6/10" : "T1 Test Co In portfolio Watch Company 7/10 Technical 6/10");
  for (const label of locale === "sk" ? ["Dostupnosť údajov o firme: 8/10", "Dostupnosť technických údajov: 9/10"] : ["Data coverage: 8/10", "Technical coverage: 9/10"]) expect(tile).toContain(`aria-label="${label}"`);
  for (const drawdown of [false, true]) expect(html).not.toContain(dualAssessment(locale, scores, drawdown));
  expect(tile.match(/class="kit-flag"/g)).toHaveLength(1);
});

it("shows eight cards on a phone and says so in the note", () => {
  const html = renderToStaticMarkup(<ScoreStrip locale="en" rows={Array.from({ length: 20 }, (_, i) => row(i, 90 - i))} />);
  expect(html).toContain("The 12 highest-scoring of 20 names");
  expect(html).toContain("The 8 highest-scoring of 20 names");
  const css = readFileSync(join(process.cwd(), "src/components/score-strip.module.css"), "utf8");
  expect(css.slice(css.indexOf("@media (max-width: 639px)"))).toContain(".cards > li:nth-child(n + 9)");
  expect(renderToStaticMarkup(<ScoreStrip locale="en" rows={[row(1, 80)]} />).match(/highest-scoring/g)).toHaveLength(1);
});

it("keeps the identity readable inside a linked score tile", () => {
  const identity = { ticker: "SAN.PA", eodhdCode: "SAN", name: "Sanofi SA", country: "France", exchange: "Euronext Paris", currency: "EUR", isin: "FR0000120578" };
  const html = renderToStaticMarkup(<ScoreStrip locale="en" rows={[{ ...row(1, 80), ticker: "SAN.PA", identity }]} />);
  expect(html).toContain("SAN.PA · Sanofi SA · Euronext Paris · EUR · ISIN FR0000120578");
  expect(html).toContain('href="/en/company/SAN.PA"');
  expect(html).not.toContain("<button");
});

it.each(["en", "sk"] as const)("marks held tickers beside dashboard stock signals (%s)", (locale) => {
  const html = renderToStaticMarkup(<ScoreStrip locale={locale} rows={[row(1, 80)]} held={new Set(["T1"])} />);
  expect(html).toContain(locale === "en" ? "In portfolio" : "V portfóliu");
});

it("keeps long exchange tickers whole on their own row", () => {
  const rows = ["DB1.XETRA", "MOWI.OL", "EXPN.LSE"].map((ticker, i) => ({ ...row(i, 80 - i), ticker }));
  const html = renderToStaticMarkup(<ScoreStrip locale="en" rows={rows} />);
  for (const ticker of ["DB1.XETRA", "MOWI.OL", "EXPN.LSE"]) expect(html).toContain(`<span class="kit-company-ticker">${ticker}</span>`);
  const css = readFileSync(join(process.cwd(), "src/components/kit/kit.css"), "utf8");
  const rule = css.match(/\.kit-company-ticker \{[^}]*\}/)?.[0] ?? "";
  expect(rule).toContain("white-space: nowrap");
  expect(rule).not.toContain("overflow-wrap");
  expect(rule).not.toContain("word-break");
});

it.each(["ADD", "START_POSITION", "HIGH_CONVICTION_ADD"] as const)("shows a drawdown state for held Buy %s despite an Ignore score", (action) => {
  const signal = { action, reasons: ["Drawdown entry: 252-session drop"] } as Signal;
  const scored = { ...row(1, 20), state: "ignore" as const, stateLabel: "Ignore" };
  const current = withCurrentSignal("en", scored, signal);
  const html = renderToStaticMarkup(<ScoreStrip locale="en" rows={[current]} held={new Set(["T1"])} />);
  expect(current.state).toBe("setup");
  expect(html).toContain("Buy on drawdown");
  expect(html).not.toContain("Conditions met");
  expect(html).toContain('class="kit-flag" title="In portfolio"');
  expect(html).not.toContain("no signal for another purchase");
  expect(heldWithoutBuy("ignore", signal)).toBe(false);
});

it.each(["en", "sk"] as const)("keeps Conditions met for an ordinary Setup and localizes the drawdown state (%s)", (locale) => {
  const setup = { ...row(1, 80), state: "setup" as const, stateLabel: locale === "en" ? "Conditions met" : "Podmienky splnené" };
  const drawdown = withCurrentSignal(locale, { ...row(2, 39), state: "ignore", stateLabel: "Ignore" } as ScreenRow, { action: "ADD", reasons: ["Drawdown entry: 63-session drop"] } as Signal);
  const html = renderToStaticMarkup(<ScoreStrip locale={locale} rows={[setup, drawdown]} />);
  expect(html).toContain(locale === "en" ? "Conditions met" : "Podmienky splnené");
  expect(html).toContain(locale === "en" ? "Buy on drawdown" : "Nákup po poklese");
});

it.each(["ignore", "broken", "insufficient"] as const)("keeps held %s as portfolio context", (state) => {
  const html = renderToStaticMarkup(<ScoreStrip locale="en" rows={[{ ...row(1, 20), state }]} held={new Set(["T1"])} />);
  expect(html).toContain("In portfolio");
  expect(heldWithoutBuy(state, { action: "HOLD" })).toBe(true);
});
