import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ShortlistData } from "@/data/shortlist";
import { applyModelLens } from "@/engine/model-lens";
import type { ShortlistRow } from "@/engine/shortlist";
import type { SectorGroup } from "@/universe/sector-groups";
import type { Theme } from "@/universe/themes";
import { DATA_RULE_IDS, dualScore, TECHNICAL_RULE_IDS } from "@/engine/dual-score";
import { ShortlistTopPicks, weightText } from "./shortlist-top-picks";

function row(rank: number, ticker: string, theme: Theme, sector: SectorGroup, over: Partial<ShortlistRow> = {}): ShortlistRow {
  return {
    ticker, sector, theme, percent: 95 - rank, evidencedPoints: 25, reportDate: null, checks: [], kept: true, dropReasons: [], notAssessed: [], flags: [],
    rank, decidedBy: rank === 1 ? null : "percent", rsReturnPercent: 10, rsPercentile: 90, tradedValueUsd: 5e6, atrPercent: 2, drawdownPercent: 5, reportSessions: null, ...over,
  };
}
const kept = [
  row(1, "CHIP", "ai-semis", "Technology"), row(2, "BOT", "robotics", "Industrials"), row(3, "BIO", "healthcare", "Healthcare"),
  row(4, "SAAS", "cloud-software", "Technology"), row(5, "FIN", "fintech", "Financial Services"), row(6, "CAR", "energy-ev", "Consumer Cyclical"),
  row(7, "SHOP", "consumer", "Consumer Cyclical"), row(8, "ODD", "unknown", "Unknown"),
];
const base: ShortlistData = {
  shortlist: {
    asOf: "2026-11-13", configVersion: "test", candidates: 10, kept, dropped: [row(0, "LOW", "other", "Basic Materials", { kept: false, rank: null, dropReasons: ["RS_LOW"] }), row(0, "ALSO", "other", "Real Estate", { kept: false, rank: null, dropReasons: ["EVIDENCE_LOW"] })],
    gates: { F1: { pass: 0, fail: 0, notAssessed: 0 }, F2: { pass: 0, fail: 0, notAssessed: 0 }, F3: { pass: 0, fail: 0, notAssessed: 0 } },
    survivors: { afterF1: 9, afterF2: 8, flaggedF3: 0 },
  },
  concentration: { total: 8, thresholdPercent: 30, groups: [], unknownCount: 1 },
  names: { CHIP: "Chip Co" }, sample: false,
};
const model = { asOf: "2026-11-13", holdings: [
  { symbol: "NVDA", weightPercent: 45.4, theme: "ai-semis" as const, sector: "Technology" as const },
  { symbol: "MSFT", weightPercent: 20.2, theme: "cloud-software" as const, sector: "Technology" as const },
  { symbol: "CRWD", weightPercent: 34.4, theme: "cybersecurity" as const, sector: "Technology" as const },
] };
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const topTable = (html: string) => html.match(/<table class="screen [^>]+>[\s\S]*?<\/table>/)?.[0] ?? "";
const topRow = (html: string, ticker: string) => topTable(html).match(new RegExp(`<tr[^>]*data-ticker="${ticker}"[^>]*>[\\s\\S]*?<\\/tr>`))?.[0] ?? "";

describe("top picks block", () => {
  it("shows one compact table with linked tickers, truncated names, score pairs and no listing disclosure", () => {
    const complete = dualScore([...DATA_RULE_IDS, ...TECHNICAL_RULE_IDS].map((id) => ({ id, matched: true })));
    const html = renderToStaticMarkup(<ShortlistTopPicks locale="en" data={{ ...base, scores: { CHIP: complete }, names: { CHIP: "A very long company name" }, identities: { CHIP: { ticker: "CHIP", eodhdCode: "CHIP", name: "Chip Co", country: "USA", exchange: "US", currency: "USD", isin: "US0000000001" } } }} limit={1} variant="dashboard" />);
    const table = topTable(html);
    expect(table).toContain("Company score");
    expect(table).toContain("Technical score");
    expect(table).toContain("Notes");
    expect(table).toContain('href="/en/company/CHIP"');
    expect(table).toContain('title="A very long company name"');
    expect(text(topRow(html, "CHIP"))).toContain("Company 10/10 Evidence coverage: 10/10 Technical 10/10 Evidence coverage: 10/10 AI and semiconductors · Technology");
    expect(topRow(html, "CHIP")).not.toContain('class="tag"');
    expect(table).not.toContain("100%");
    expect(table).not.toContain("Listing details");
    expect(table).not.toContain("Order decided by");
    expect(table).not.toContain("Highest ranked by the rules");
    expect(html).toContain("ISIN US0000000001");
  });

  it("shows evidence coverage and real risk markers, while omitting the default report marker", () => {
    const complete = dualScore([...DATA_RULE_IDS, ...TECHNICAL_RULE_IDS].map((id) => ({ id, matched: true })));
    const incomplete = dualScore([...DATA_RULE_IDS.filter((id) => id !== "catalyst"), ...TECHNICAL_RULE_IDS].map((id) => ({ id, matched: true })));
    expect(incomplete.data.evidenced).toBe(8);
    const rows = [kept[0], row(2, "BOT", "industrials", "Industrials", { notAssessed: ["report", "liquidity"], flags: ["REPORT_SOON"] })];
    const data = { ...base, shortlist: { ...base.shortlist, kept: rows }, scores: { CHIP: complete, BOT: incomplete } };
    for (const locale of ["en", "sk"] as const) {
      const html = renderToStaticMarkup(<ShortlistTopPicks locale={locale} data={data} limit={2} variant="scanner" />);
      const bot = text(topRow(html, "BOT"));
      expect(bot).toContain(locale === "en" ? "Evidence coverage: 8/10" : "Dostupnosť údajov: 8/10");
      expect(bot).toContain(locale === "en" ? "Earnings report within 5 sessions." : "Zverejnenie výsledkov do 5 obchodných dní.");
      expect(bot).toContain(locale === "en" ? "Traded value: Not assessed" : "Denný obrat: Nevyhodnotené");
      expect(bot).not.toContain(locale === "en" ? "Earnings report: Not assessed" : "Zverejnenie výsledkov: Nevyhodnotené");
      expect(topRow(html, "BOT")).toContain("class=\"tag\"");
      expect(topRow(html, "CHIP")).not.toContain("class=\"tag\"");
      expect(bot).not.toMatch(/Industrials · Industrials|Priemysel · Priemysel/);
      expect(topTable(html)).not.toContain("Evidence is incomplete");
    }
  });

  it("formats model weights as whole percent for customers and one decimal for the owner", () => {
    expect(weightText("en", 45.4, false)).toBe("45%");
    expect(weightText("en", 45.4, true)).toBe("45.4%");
    expect(weightText("sk", 45.4, true)).toBe("45,4 %");
  });

  it.each(["en", "sk"] as const)("labels the collect-only row within top picks (%s)", (locale) => {
    const rows = [kept[0], row(2, "EXT", "ai-semis", "Technology", { collectOnly: true })];
    const data = { ...base, shortlist: { ...base.shortlist, kept: rows } };
    const html = renderToStaticMarkup(<ShortlistTopPicks locale={locale} data={data} limit={2} variant="scanner" />);
    const label = locale === "en" ? "No signal yet (collect-only list)" : "Zatiaľ bez signálu (iba zber údajov)";
    expect(topRow(html, "EXT").split(label)).toHaveLength(2);
    expect(topRow(html, "CHIP")).not.toContain(label);
  });

  it("keeps the first N in lens order, places cap exceptions in notes and keeps the lens summary", () => {
    const data = { ...base, lens: applyModelLens(kept, model), exactWeights: false };
    const html = renderToStaticMarkup(<ShortlistTopPicks locale="en" data={data} limit={8} variant="dashboard" />);
    const plain = text(html);
    expect([...topTable(html).matchAll(/data-ticker="([A-Z]+)"/g)].map((m) => m[1])).toEqual(["BOT", "BIO", "SAAS", "FIN", "CAR", "SHOP", "ODD", "CHIP"]);
    expect(plain).toContain("The first 8 of 8 names follow the published screening rules");
    expect(plain).toContain("Model portfolio: 45% AI and semiconductors and 34% Cybersecurity.");
    expect(plain).toContain("Other shown themes in the model portfolio: 20% Cloud and software.");
    expect(plain).toContain("Sectors above the model portfolio cap: 100% Technology.");
    expect(plain).toContain("The names here would broaden the model portfolio with");
    expect(topRow(html, "CHIP")).toContain("Over 25% model portfolio cap");
    expect(topRow(html, "CHIP")).toContain("Technology over 30% sector cap");
    expect(topRow(html, "SAAS")).toContain("Technology over 30% sector cap");
    expect(topRow(html, "SAAS")).not.toContain("Over 25% model portfolio cap");
    expect(plain).toContain("Weights are rounded to whole percent");
    expect(plain).toContain("All Conditions met names (10)");
    expect(plain).not.toMatch(/\b(buy|sell|hold|you should|recommend\w*)\b/i);
  });

  it("localizes the table and cap notes in Slovak", () => {
    const html = renderToStaticMarkup(<ShortlistTopPicks locale="sk" data={{ ...base, lens: applyModelLens(kept, model) }} limit={8} variant="dashboard" />);
    expect(topTable(html)).toContain("Skóre firmy");
    expect(topTable(html)).toContain("Technické skóre");
    expect(topRow(html, "CHIP")).toContain("Nad limitom 25 % modelového portfólia");
    expect(topRow(html, "CHIP")).toContain("Technológie: nad limitom 30 % na sektor");
    expect(text(html)).toContain("Ďalšie zobrazené témy v modelovom portfóliu: 20 % Cloud a softvér.");
  });

  it("keeps the shortlist order when no portfolio snapshot is stored", () => {
    const html = renderToStaticMarkup(<ShortlistTopPicks locale="sk" data={{ ...base, lens: null }} limit={5} variant="dashboard" />);
    expect([...topTable(html).matchAll(/data-ticker="([A-Z]+)"/g)].map((m) => m[1])).toEqual(["CHIP", "BOT", "BIO", "SAAS", "FIN"]);
    expect(text(html)).toContain("Modelové portfólio nie je k dispozícii");
    expect(html).toContain('data-lens-summary="off"');
  });

  it("does not assign a theme cap to an Other name", () => {
    const other = { asOf: "2026-11-13", holdings: [{ symbol: "BANK", weightPercent: 40, theme: "other" as const, sector: "Financial Services" as const }, { symbol: "NVDA", weightPercent: 60, theme: "ai-semis" as const, sector: "Technology" as const }] };
    const rows = [row(1, "INS", "other", "Financial Services")];
    const data = { ...base, shortlist: { ...base.shortlist, kept: rows }, lens: applyModelLens(rows, other), exactWeights: false };
    const html = renderToStaticMarkup(<ShortlistTopPicks locale="en" data={data} limit={6} variant="dashboard" />);
    expect(topRow(html, "INS")).not.toContain("Over 25% model portfolio cap");
    expect(text(html)).toContain("Other shown themes in the model portfolio: 40% Other.");
  });

  it("shows exact weights to the owner in the lens summary", () => {
    const html = renderToStaticMarkup(<ShortlistTopPicks locale="en" data={{ ...base, lens: applyModelLens(kept, model), exactWeights: true }} limit={6} variant="dashboard" />);
    expect(text(html)).toContain("Model portfolio: 45.4% AI and semiconductors and 34.4% Cybersecurity.");
    expect(text(html)).toContain("From the stored IBKR snapshot of");
  });
});
