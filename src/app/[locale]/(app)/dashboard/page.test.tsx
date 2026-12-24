import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gzipSync } from "node:zlib";
import { scoredUniverse } from "@/data/scored";
import { samplePortfolio } from "@/portfolio/fixture";

const scores = vi.fn();
const portfolio = vi.fn();
const indexed = vi.fn();
const viewer = vi.fn();
const changes = vi.fn();
const etfChanges = vi.fn();
const etfTop = vi.fn();
const heldSignals = vi.fn();
vi.mock("@/data/store", () => ({ latestScoreSummaries: () => scores(), latestScores: () => scores(), latestPortfolio: () => portfolio(), portfolioIndexedSeries: () => indexed(), brokerSymbolsForOwner: async () => ({}), stale: () => false }));
vi.mock("@/viewer/get-viewer", () => ({ getViewer: () => viewer() }));
vi.mock("@/data/state-changes", () => ({ latestStateChanges: () => changes() }));
vi.mock("@/data/etf-state-changes", () => ({ latestEtfBandChanges: () => etfChanges() }));
vi.mock("@/data/macro-calendar-store", () => ({ storedMacroEvents: async () => [] }));
vi.mock("@/db/etf-catalog", async (importOriginal) => ({ ...await importOriginal<typeof import("@/db/etf-catalog")>(), etfTopRated: () => etfTop() }));
vi.mock("@/data/held-signals", () => ({ currentHeldSignals: () => heldSignals(), currentSignals: () => heldSignals() }));
import Dashboard, * as page from "./page";

const props = (locale = "sk") => ({ params: Promise.resolve({ locale }) });
const plus = { tier: "paid", preview: false, userId: "3", plan: "plus" };
const owner = { tier: "admin", preview: false, owner: true, userId: "1" };
const fund = (listingKey: string, percent: number, band: string, incompleteData = false) => ({ listingKey, name: `${listingKey} World Equity UCITS ETF`, mnemonic: listingKey, exchange: "XETRA", isin: null, assetClass: "equity", percent, band, incompleteData, evidencedMax: 90, groupsWithData: 7, applicableGroups: 7, terPct: 0.2, aumEurM: 900, aumGap: null });
const env = { ...process.env };
const series = Array.from({ length: 6 }, (_, index) => ({ date: `2026-11-0${index + 2}`, portfolio: 100 + index, benchmark: 100 + index / 2 }));

beforeEach(() => {
  process.env.DATA_MODE = "db";
  viewer.mockResolvedValue(plus);
  scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: null, stale: false });
  portfolio.mockResolvedValue(null);
  indexed.mockResolvedValue({ points: [], twrPercent: null, benchmarkPercent: null });
  changes.mockResolvedValue([]);
  etfChanges.mockResolvedValue({ asOf: null, comparable: false, changes: [] });
  etfTop.mockResolvedValue({ groups: [], sample: false });
  heldSignals.mockResolvedValue([]);
});
afterEach(() => { process.env = { ...env }; vi.clearAllMocks(); });

describe("dashboard overview", () => {
  it.each(["en", "sk"])("shows both scores and separate coverage in the primary stock summary (%s)", async (locale) => {
    const [row] = await scoredUniverse();
    scores.mockResolvedValue({ rows: [row], sample: false, lastUpdated: row.result.asOf, stale: false });
    const html = renderToStaticMarkup(await Dashboard(props(locale)));
    expect(html).toContain(locale === "en" ? "Company data" : "Údaje o firme");
    expect(html).toContain(locale === "en" ? "Technical score" : "Technické skóre");
    expect(html).toContain(locale === "en" ? "Evidence coverage" : "Dostupnosť údajov");
  });
  it.each(["en", "sk"])("shows current held Buy and Thesis broken ideas only behind the action flag (%s)", async (locale) => {
    const [row] = await scoredUniverse();
    scores.mockResolvedValue({ rows: [row], sample: false, lastUpdated: row.result.asOf, stale: false });
    portfolio.mockResolvedValue({ asOf: row.result.asOf, publishOn: row.result.asOf, sample: false, series: [], weights: [{ symbol: row.instrument.ticker, weightPercent: 100 }] });
    heldSignals.mockResolvedValue([{ symbol: row.instrument.ticker, action: "ADD" }]);
    process.env.ADVICE_OUTPUT = "on";
    const buy = renderToStaticMarkup(await Dashboard(props(locale)));
    expect(buy).toContain("data-held-signals");
    expect(buy).toContain(locale === "en" ? "In portfolio" : "V portfóliu");
    expect(buy).toContain(locale === "en" ? "Buy" : "Kúpiť");
    heldSignals.mockResolvedValue([{ symbol: row.instrument.ticker, action: "THESIS_BROKEN" }]);
    const broken = renderToStaticMarkup(await Dashboard(props(locale)));
    expect(broken).toContain(locale === "en" ? "Thesis broken" : "Téza neplatí");
    expect(broken).toContain(row.instrument.ticker);
    process.env.ADVICE_OUTPUT = "off";
    expect(renderToStaticMarkup(await Dashboard(props(locale)))).not.toContain("data-held-signals");
  });
  it.each(["en", "sk"])("shows empty and stale live data in %s", async (locale) => {
    const empty = renderToStaticMarkup(await Dashboard(props(locale)));
    expect(empty).toContain(locale === "en" ? "No data yet" : "Zatiaľ tu nie sú údaje");
    expect(empty).not.toMatch(/SAMPLE DATA|UKÁŽKOVÉ ÚDAJE/);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: "2026-01-01", stale: true });
    const old = renderToStaticMarkup(await Dashboard(props(locale)));
    expect(old).toContain(locale === "en" ? "Stale since" : "Neaktuálne od");
  });

  it("uses dashboard metadata and puts the portfolio first, then stocks, then ETFs", async () => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: true, lastUpdated: rows[0].result.asOf, stale: false });
    portfolio.mockResolvedValue(samplePortfolio);
    const meta = await page.generateMetadata(props());
    expect(meta.alternates?.canonical).toBe("/sk/dashboard");
    expect(meta.title).toBe("Prehľad");
    const html = renderToStaticMarkup(await Dashboard(props()));
    const order = ["data-portfolio", "data-stocks-block", "data-etf-block"].map((marker) => html.indexOf(marker));
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("Akcie s najvyšším skóre");
    expect(html).toContain("Zmeny stavov");
    expect(html).toMatch(/href="\/sk\/company\/[A-Z.]+"/);
    expect(html).not.toContain("Hľadať medzi hodnotenými akciami");
    expect(html).not.toContain("data-investor-paths");
  });

  it("shows the chart, KPIs, disclosure, delay note and the largest weights from the published snapshot", async () => {
    portfolio.mockResolvedValue({ asOf: "2026-11-07", publishOn: "2026-11-10", sample: false, series: [], costReturnPercent: { stocks: 12.34 },
      weights: [{ symbol: "NVDA", weightPercent: 40 }, { symbol: "MSFT", weightPercent: 25 }, { symbol: "AMZN", weightPercent: 15 }, { symbol: "GOOGL", weightPercent: 10 }, { symbol: "META", weightPercent: 6 }, { symbol: "TSM", weightPercent: 4, assetCategory: "STK", subCategory: "COMMON" }] });
    indexed.mockResolvedValue({ points: series, twrPercent: 5, benchmarkPercent: 2.5 });
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(indexed).toHaveBeenCalledOnce();
    expect(html).toContain("Owner&#x27;s portfolio");
    expect(html).toContain("Return since start");
    expect(html).toContain("SPY over the same period");
    expect(html).toContain('pathLength="1"');
    expect(html).toContain("Published one trading day after the statement date.");
    expect(html).toContain("The site owner holds the positions shown.");
    expect(html).toContain("The 5 largest of 6 positions by weight.");
    expect(html).toContain("NVDA");
    expect(html).not.toContain(">TSM<");
    expect(html).toContain("Return against cost (past, not a forecast)");
    expect(html).toContain("+12.34 %");
    expect(html).toContain("No ETF held");
    expect(html).not.toMatch(/EUR|€/);
  });

  it("splits share, return against cost and count by the Flex asset class", async () => {
    portfolio.mockResolvedValue({ asOf: "2026-11-07", publishOn: "2026-11-10", sample: false, series: [], costReturnPercent: { stocks: 3.5, etf: -1.25 },
      weights: [{ symbol: "AAPL", weightPercent: 70, assetCategory: "STK", subCategory: "COMMON" }, { symbol: "VWCE", weightPercent: 30, assetCategory: "STK", subCategory: "ETF" }] });
    const html = renderToStaticMarkup(await Dashboard(props("sk")));
    const card = (assetClass: string) => html.match(new RegExp(`<article[^>]*data-asset-class="${assetClass}"[\\s\\S]*?</article>`))?.[0] ?? "";
    expect(card("stocks")).toContain("70,0 %");
    expect(card("stocks")).toContain("+3,50 %");
    expect(card("etf")).toContain("30,0 %");
    expect(card("etf")).toContain("−1,25 %");
    expect(card("etf")).not.toContain("Žiadne ETF v portfóliu");
    expect(card("etf")).toContain("Výnos oproti nákupnej cene (doterajší, nie prognóza)");
  });

  it("shows the history notice below the minimum number of points", async () => {
    portfolio.mockResolvedValue({ asOf: "2026-11-07", publishOn: "2026-11-10", sample: false, series: [], weights: [{ symbol: "NVDA", weightPercent: 100 }] });
    indexed.mockResolvedValue({ points: series.slice(0, 2), twrPercent: null, benchmarkPercent: null });
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(html).toContain("History builds from");
    expect(html).not.toContain("pc-line-portfolio");
  });

  it("renders the ETF block with band changes and top-rated tiles for an entitled viewer", async () => {
    viewer.mockResolvedValue(owner);
    etfChanges.mockResolvedValue({ asOf: "2026-11-20", comparable: true, changes: [{ listingKey: "VWCE.XETRA", name: "Vanguard FTSE All-World", mnemonic: "VWCE", from: "mostlyMet", to: "rulesMet", asOf: "2026-11-20" }] });
    etfTop.mockResolvedValue({ groups: [{ assetClass: "equity", funds: [fund("AAA", 70, "mostlyMet"), fund("BBB", 80, "rulesMet"), fund("CCC", 75, "mostlyMet", true)] }], sample: false });
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    const block = html.slice(html.indexOf("data-etf-block"));
    expect(block).toContain("Rating band changes");
    expect(block).toContain("VWCE: Mostly met to Rules met");
    expect(block).toContain('data-band="rulesMet"');
    expect(block).toContain('href="/en/etf/fund/VWCE.XETRA"');
    expect(block).toContain("Highest ETF ratings");
    expect([...block.matchAll(/href="\/en\/etf\/fund\/(\w+)\.?/g)].map((match) => match[1]).slice(1)).toEqual(["BBB", "CCC", "AAA"]);
    expect(block).toContain("Incomplete data");
    expect(block).toContain('aria-describedby="etf-disclaimer"');
    expect(block).toContain('id="etf-disclaimer"');
  });

  it("orders tied ETF tiles by EUR AUM like the top-rated read", async () => {
    viewer.mockResolvedValue(owner);
    etfTop.mockResolvedValue({ groups: [{ assetClass: "equity", funds: [{ ...fund("TA", 80, "rulesMet"), aumEurM: 1000 }] }, { assetClass: "bond", funds: [{ ...fund("TB", 80, "rulesMet"), aumEurM: 2000 }] }], sample: false });
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    const block = html.slice(html.indexOf("data-etf-block"));
    expect([...block.matchAll(/href="\/en\/etf\/fund\/(\w+)"/g)].map((match) => match[1])).toEqual(["TB", "TA"]);
  });

  it("shows an empty band strip and the empty top list", async () => {
    etfChanges.mockResolvedValue({ asOf: "2026-11-20", comparable: true, changes: [] });
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(html).toContain("No rating band changed among the 50 highest rated funds in the latest run.");
    expect(html).toContain("No fund has a current rating yet.");
  });

  it.each([["en", "Not enough rating history to compare yet."], ["sk", "Na porovnanie zatiaľ chýbajú staršie hodnotenia."]])("says when there is no earlier run to compare (%s)", async (locale, text) => {
    etfChanges.mockResolvedValue({ asOf: "2026-11-20", comparable: false, changes: [] });
    const html = renderToStaticMarkup(await Dashboard(props(locale)));
    expect(html).toContain(text);
    expect(html).not.toContain("No rating band changed");
  });

  it("keeps the state strip pause control, the band labels and the disclaimer link on the stock tiles", async () => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: true, lastUpdated: rows[0].result.asOf, stale: false });
    changes.mockResolvedValue([{ ticker: "NVDA", from: "watch", to: "setup", asOf: rows[0].result.asOf }, { ticker: "AMD", from: "wait", to: "watch", asOf: rows[0].result.asOf }]);
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    const stocks = html.slice(html.indexOf("data-stocks-block"), html.indexOf("data-etf-block"));
    expect(stocks).toContain("kit-strip-toggle");
    expect(stocks).toContain("NVDA: Watching to Conditions met");
    expect(stocks).toContain('aria-describedby="stocks-disclaimer"');
    expect(stocks).toContain('id="stocks-disclaimer"');
    expect(stocks).toMatch(/class="kit-chip" data-state="\w+"/);
    expect(stocks).not.toContain("Buy zone");
  });

  it("uses no advice wording in the new sections", async () => {
    viewer.mockResolvedValue(owner);
    portfolio.mockResolvedValue(samplePortfolio);
    etfTop.mockResolvedValue({ groups: [{ assetClass: "equity", funds: [fund("AAA", 80, "rulesMet")] }], sample: false });
    for (const locale of ["en", "sk"]) {
      const html = renderToStaticMarkup(await Dashboard(props(locale)));
      const board = html.slice(html.indexOf("data-portfolio"));
      expect(board).not.toMatch(/\b(?:buy|sell|add|recommended?|best|top picks)\b|kúpiť|kúpte|predať|predajte|prikúp|odporúčame|najlepš/i);
    }
  });

  it("hides the ETF block from a viewer without fund access", async () => {
    process.env.DATA_MODE = "fixture";
    process.env.EODHD_PRIVATE_USE = "off";
    viewer.mockResolvedValue({ tier: "free", preview: false });
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(html).toContain("data-stocks-block");
    expect(html).not.toContain("data-etf-block");
    expect(etfTop).not.toHaveBeenCalled();
    expect(etfChanges).not.toHaveBeenCalled();
  });

  it("shows the visitor version during owner preview and reads no stock, portfolio or ETF data", async () => {
    viewer.mockResolvedValue({ tier: "free", preview: true, owner: true });
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(scores).not.toHaveBeenCalled();
    expect(portfolio).not.toHaveBeenCalled();
    expect(etfTop).not.toHaveBeenCalled();
    expect(html).toContain("data-visitor-board");
    expect(html).toContain("data-plan-row");
    expect(html).not.toContain("data-investor-paths");
    expect(html).not.toContain("data-etf-block");
  });

  it("shows no shortlist lock in the fixture sample universe during owner preview", async () => {
    process.env.DATA_MODE = "fixture";
    viewer.mockResolvedValue({ tier: "free", preview: true, owner: true });
    scores.mockResolvedValue({ rows: [], sample: true, lastUpdated: null, stale: false });
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(html).not.toContain("data-tier-lock");
    expect(html).not.toContain("data-etf-block");
    expect(etfTop).not.toHaveBeenCalled();
  });

  it("no longer reads the removed dashboard sources", () => {
    const source = readFileSync(join(process.cwd(), "src/app/[locale]/(app)/dashboard/page.tsx"), "utf8");
    for (const name of ["latestCrossMarketData", "latestPeriodPrices", "latestShortlist", "withModelLens", "shortlistAccess", "ShortlistLock", "publicHorizons", "ScannerTable", "ProfileLists", "PeriodHighlights", "PortfolioStructure", "ShortlistTopPicks"]) expect(source).not.toContain(name);
  });

  it("keeps a 511-name dashboard small and links only the top names", async () => {
    const fixture = await scoredUniverse();
    const rows = Array.from({ length: 511 }, (_, index) => {
      const original = fixture[index % fixture.length];
      const ticker = `T${index.toString().padStart(3, "0")}`;
      return { instrument: { ...original.instrument, ticker, name: `Company ${index}` }, result: { ...original.result, ticker, inputs: { ...original.result.inputs, bars: [] } } };
    });
    scores.mockResolvedValue({ rows, sample: true, lastUpdated: rows[0].result.asOf, stale: false });
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(html).toContain("511");
    expect([...html.matchAll(/href="\/en\/company\//g)].length).toBeLessThanOrEqual(12);
    expect(gzipSync(html).length).toBeLessThan(100_000);
  }, 30_000);
});
