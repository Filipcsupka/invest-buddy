import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/viewer/viewer";

const scores = vi.fn();
const portfolio = vi.fn();
const viewer = vi.fn();
const changes = vi.fn();
const etfTop = vi.fn();
const etfChanges = vi.fn();
const macro = vi.fn();
vi.mock("@/data/store", () => ({ latestScoreSummaries: () => scores(), latestScores: () => scores(), latestPortfolio: () => portfolio(), brokerSymbolsForOwner: async () => ({}) }));
vi.mock("@/data/state-changes", () => ({ latestStateChanges: () => changes() }));
vi.mock("@/viewer/get-viewer", () => ({ getViewer: () => viewer() }));
vi.mock("@/data/macro-calendar-store", () => ({ storedMacroEvents: () => macro() }));
vi.mock("@/data/etf-state-changes", () => ({ latestEtfBandChanges: () => etfChanges() }));
vi.mock("@/db/etf-catalog", async (importOriginal) => ({ ...await importOriginal<typeof import("@/db/etf-catalog")>(), etfTopRated: () => etfTop() }));
import Dashboard, { dashboardStockAccess, generateMetadata } from "./page";

const props = (locale: "en" | "sk") => ({ params: Promise.resolve({ locale }) });
const viewers: Record<string, Viewer> = {
  anonymous: { tier: "free", preview: false },
  free: { tier: "free", preview: false, userId: "6", plan: "free" },
  passive: { tier: "free", preview: false, userId: "5", plan: "passive" },
  plus: { tier: "paid", preview: false, userId: "3", plan: "plus" },
  trial: { tier: "paid", preview: false, userId: "4", plan: "trial" },
  owner: { tier: "admin", preview: false, owner: true, userId: "1" },
  ownerPreview: { tier: "free", preview: true, owner: true, userId: null },
};
/** The card for one path, cut from the rendered HTML. */
const card = (html: string, path: string) => html.match(new RegExp(`<article[^>]*data-path="${path}"[\\s\\S]*?</article>`))?.[0] ?? "";
const env = { ...process.env };

beforeEach(() => {
  process.env.EODHD_PRIVATE_USE = "on";
  process.env.MARKETS_VIEWS = "on";
  delete process.env.VENDOR_DISPLAY_LICENSE;
  scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: null, stale: false });
  portfolio.mockResolvedValue(null);
  changes.mockResolvedValue([]);
  etfTop.mockResolvedValue({ groups: [], sample: false });
  etfChanges.mockResolvedValue({ asOf: null, comparable: false, changes: [] });
  macro.mockResolvedValue([]);
});
afterEach(() => { process.env = { ...env }; vi.clearAllMocks(); });

describe("dashboard stock access", () => {
  it.each([
    ["anonymous", false], ["free", false], ["passive", false], ["plus", true], ["trial", true], ["owner", true], ["ownerPreview", false],
  ] as const)("private use on: %s gets the stock board: %s", (name, expected) => {
    expect(dashboardStockAccess(viewers[name]!, { EODHD_PRIVATE_USE: "on" })).toBe(expected);
  });
  it.each(["anonymous", "free", "passive"] as const)("%s cannot see stored stock scores under either flag", (name) => {
    const viewer = viewers[name]!;
    for (const privateUse of ["on", "off"])
      for (const licence of ["on", "off"]) {
        expect(dashboardStockAccess(viewer, { EODHD_PRIVATE_USE: privateUse, DATA_MODE: "db", VENDOR_DISPLAY_LICENSE: licence })).toBe(false);
        // Fixture mode is the checked-in sample universe: it stays open only while private use is off.
        expect(dashboardStockAccess(viewer, { EODHD_PRIVATE_USE: privateUse, DATA_MODE: "fixture", VENDOR_DISPLAY_LICENSE: licence })).toBe(privateUse === "off");
      }
  });
  it.each(["plus", "trial", "owner"] as const)("private use off: %s keeps the board", (name) => {
    expect(dashboardStockAccess(viewers[name]!, { EODHD_PRIVATE_USE: "off", DATA_MODE: "db" })).toBe(true);
  });
});

describe("choose your path", () => {
  it.each(["anonymous", "free", "passive"] as const)("%s: renders the plans and reads no stock, portfolio or market data", async (name) => {
    viewer.mockResolvedValue(viewers[name]);
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(html.includes("Choose your path")).toBe(name !== "anonymous");
    expect(html.includes("data-plan-row")).toBe(name === "anonymous");
    expect(scores).not.toHaveBeenCalled();
    expect(portfolio).not.toHaveBeenCalled();
    expect(changes).not.toHaveBeenCalled();
    expect(html.includes("data-state=\"setup\"")).toBe(name === "anonymous");
    expect(html.includes("Sample data")).toBe(name === "anonymous");
    expect(html).not.toContain("data-portfolio");
    expect(html).not.toContain("data-stocks-block");
    expect(html.includes("data-etf-block")).toBe(name === "passive");
  });

  it.each([
    ["en", "Active investor", "Passive investor", "Market overview", "€9.90 a month", "€5 a month", "or €99 a year", "or €50 a year", "Free"],
    ["sk", "Aktívny investor", "Pasívny investor", "Prehľad trhu", "9,90 € mesačne", "5 € mesačne", "alebo 99 € ročne", "alebo 50 € ročne", "Zadarmo"],
  ] as const)("shows three cards with plan, price and links in %s for a free account", async (locale, active, passive, overview, activePrice, passivePrice, activeYear, passiveYear, free) => {
    viewer.mockResolvedValue(viewers.free);
    const html = renderToStaticMarkup(await Dashboard(props(locale)));
    const normal = html.replace(/[\u00a0\u202f]/g, " ");
    for (const text of [active, passive, overview, activePrice, passivePrice, activeYear, passiveYear, free]) expect(normal).toContain(text);
    expect(card(html, "active")).toContain('data-state="locked"');
    expect(card(html, "active")).toContain(`href="/${locale}/pricing#plus"`);
    expect(card(html, "passive")).toContain('data-state="locked"');
    expect(card(html, "passive")).toContain(`href="/${locale}/pricing#passive"`);
    expect(card(html, "overview")).toContain('data-state="current"');
    expect(card(html, "overview")).toContain(`href="/${locale}/methodology"`);
    expect(html).not.toContain("data-plan-row");
    expect(html).not.toContain("data-visitor-board");
  });

  it.each([
    ["en", "The stock screen, part of Plus", "Sample data", "Real filings, plain numbers", "Plans", "Compare the plans", ["Free", "Passive", "€5 a month", "Plus", "€9.90 a month"], "A sample scoreboard with invented companies"],
    ["sk", "Prehľad akcií, súčasť plánu Plus", "Ukážkové údaje", "Skutočné hlásenia, jasné čísla", "Plány", "Porovnať plány", ["Zadarmo", "Pasívny", "5 € mesačne", "Plus", "9,90 € mesačne"], "Ukážkový prehľad skóre s vymyslenými firmami"],
  ] as const)("shows a visitor the sample scoreboard, macro calendar and SEC rows first, then one plan row linking to pricing (%s)", async (locale, board, stamp, facts, plans, action, parts, lede) => {
    viewer.mockResolvedValue(viewers.anonymous);
    macro.mockResolvedValue([{ date: new Date().toISOString().slice(0, 10), kind: "CPI", label: "CPI" }]);
    const html = renderToStaticMarkup(await Dashboard(props(locale))).replace(/[\u00a0\u202f]/g, " ");
    const order = ["data-visitor-board", board, "<time dateTime=", facts, "data-plan-row", plans, action].map((part) => html.indexOf(part));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toContain(stamp);
    expect(html).toContain(lede);
    expect(html).toContain("sec.gov");
    const row = html.match(/<section[^>]*data-plan-row=""[\s\S]*?<\/section>/)?.[0] ?? "";
    for (const part of parts) expect(row).toContain(part);
    expect(row.match(/<li/g)).toHaveLength(3);
    expect(row.match(/href="/g)).toHaveLength(1);
    expect(row).toContain(`href="/${locale}/pricing"`);
    expect(row).not.toMatch(/\b(?:buy|sell|trader|recommend|best|returns?|guarantee)\b|obchodník|kúp|predaj|odporúč|najlepš|výnos|zaručen/i);
    expect(html).not.toContain("data-investor-paths");
    expect(html).not.toContain(`href="/${locale}/company/`);
    expect(scores).not.toHaveBeenCalled();
    expect(portfolio).not.toHaveBeenCalled();
    expect(etfTop).not.toHaveBeenCalled();
  });

  it.each(["en", "sk"] as const)("describes the visitor dashboard in its metadata (%s)", async (locale) => {
    const meta = await generateMetadata(props(locale));
    expect(meta.description).toContain(locale === "en" ? "A sample scoreboard" : "Ukážkový prehľad skóre");
    expect(meta.description).not.toMatch(/owner|prevádzkovateľ|SPY/i);
  });

  it("highlights the free account's own path and locks the paid ones", async () => {
    viewer.mockResolvedValue(viewers.free);
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(card(html, "overview")).toContain('data-state="current"');
    expect(card(html, "overview")).toContain("Your plan");
    expect(card(html, "passive")).toContain("Not in your plan");
    expect(card(html, "active")).toContain('data-state="locked"');
  });

  it("highlights Passive, opens ETFs and the indices, and locks Active with a link to its plan", async () => {
    viewer.mockResolvedValue(viewers.passive);
    const html = renderToStaticMarkup(await Dashboard(props("sk")));
    expect(card(html, "passive")).toContain('data-state="current"');
    expect(card(html, "passive")).toContain('href="/sk/etf"');
    expect(card(html, "passive")).toContain("Váš plán");
    expect(card(html, "overview")).toContain('data-state="open"');
    expect(card(html, "overview")).toContain('href="/sk/indices"');
    expect(card(html, "active")).toContain('data-state="locked"');
    expect(card(html, "active")).toContain('href="/sk/pricing#plus"');
    expect(card(html, "active")).toContain("Nie je vo vašom pláne");
  });

  it.each(["plus", "trial"] as const)("%s: gets the overview without path cards", async (name) => {
    viewer.mockResolvedValue(viewers[name]);
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(html).not.toContain("data-investor-paths");
    expect(html).toContain("data-portfolio");
    expect(html).toContain("data-stocks-block");
    expect(html).toContain("data-etf-block");
    expect(scores).toHaveBeenCalled();
  });

  it("shows no path cards to the owner, and the visitor view in the owner's free preview", async () => {
    viewer.mockResolvedValue(viewers.owner);
    const owner = renderToStaticMarkup(await Dashboard(props("en")));
    expect(owner).not.toContain("data-investor-paths");
    expect(owner).not.toContain("data-plan-row");
    viewer.mockResolvedValue(viewers.ownerPreview);
    const preview = renderToStaticMarkup(await Dashboard(props("en")));
    expect(preview).toContain("data-visitor-board");
    expect(preview).toContain("data-plan-row");
    expect(preview).not.toContain("data-investor-paths");
  });

  it("describes the free overview with indices once a vendor licence is in place", async () => {
    process.env.EODHD_PRIVATE_USE = "off";
    process.env.VENDOR_DISPLAY_LICENSE = "on";
    viewer.mockResolvedValue(viewers.free);
    const html = renderToStaticMarkup(await Dashboard(props("en")));
    expect(card(html, "overview")).toContain('href="/en/indices"');
    expect(card(html, "overview")).toContain("Open the market overview");
    expect(card(html, "overview")).toContain("indices, the economy page, the calendar");
  });

  it.each(["en", "sk"] as const)("uses no advice, trader or return wording in %s", async (locale) => {
    viewer.mockResolvedValue(viewers.passive);
    const html = renderToStaticMarkup(await Dashboard(props(locale)));
    const block = html.slice(html.indexOf("data-investor-paths"), html.indexOf("</section>", html.indexOf("data-investor-paths")));
    expect(block).not.toMatch(/\b(?:buy|sell|trader|recommend|best|returns?|guarantee)\b|obchodník|kúp|predaj|odporúč|najlepš|výnos|zaručen/i);
  });
});

it("gives a Passive viewer the full overview in the fixture sample universe", async () => {
  process.env.EODHD_PRIVATE_USE = "off";
  process.env.DATA_MODE = "fixture";
  viewer.mockResolvedValue({ tier: "free", preview: false, userId: "5", plan: "passive" });
  const html = renderToStaticMarkup(await Dashboard(props("en")));
  expect(html).not.toContain("data-investor-paths");
  expect(html).toContain("data-stocks-block");
  expect(html).toContain("data-etf-block");
});

it.each([["en", "Stocks", "ETFs", "Indices"], ["sk", "Akcie", "ETF", "Indexy"]] as const)("gives each card its area colour and name: Active=Stocks, Passive=ETF, Market overview=Indices (%s)", async (locale, stocks, etf, indices) => {
  viewer.mockResolvedValue({ tier: "free", preview: false, userId: "6", plan: "free" });
  const html = renderToStaticMarkup(await Dashboard(props(locale)));
  expect(card(html, "active")).toMatch(/data-area="stocks"/);
  expect(card(html, "active")).toContain(`<span class="kit-area" data-area="stocks"><span class="kit-area-dot" aria-hidden="true"></span><span>${stocks}</span>`);
  expect(card(html, "passive")).toContain(`data-area="etf"><span class="kit-area-dot" aria-hidden="true"></span><span>${etf}</span>`);
  expect(card(html, "overview")).toContain(`data-area="indices"><span class="kit-area-dot" aria-hidden="true"></span><span>${indices}</span>`);
});

it.each([
  ["anonymous", { tier: "free", preview: false }],
  ["free", { tier: "free", preview: false, userId: "6", plan: "free" }],
  ["passive", { tier: "free", preview: false, userId: "5", plan: "passive" }],
] as const)("%s gets no stored stock data in the HTML with or without a licence", async (_name, who) => {
  process.env.DATA_MODE = "db";
  for (const privateUse of ["on", "off"])
    for (const licence of ["on", "off"]) {
      process.env.EODHD_PRIVATE_USE = privateUse;
      process.env.VENDOR_DISPLAY_LICENSE = licence;
      viewer.mockResolvedValue(who);
      const html = renderToStaticMarkup(await Dashboard(props("en")));
      expect(html).toContain("userId" in who ? "data-investor-paths" : "data-plan-row");
      expect(html).not.toContain('href="/en/company/');
      expect(html).not.toContain("data-stocks-block");
      expect(scores).not.toHaveBeenCalled();
      expect(portfolio).not.toHaveBeenCalled();
      expect(changes).not.toHaveBeenCalled();
    }
});

it("private use off with a display licence: a visitor still gets only the sample view and the plan row", async () => {
  process.env.EODHD_PRIVATE_USE = "off";
  process.env.DATA_MODE = "db";
  process.env.VENDOR_DISPLAY_LICENSE = "on";
  viewer.mockResolvedValue({ tier: "free", preview: false });
  const html = renderToStaticMarkup(await Dashboard(props("en")));
  expect(html).toContain("data-visitor-board");
  expect(html).toContain("data-plan-row");
  expect(scores).not.toHaveBeenCalled();
});

it("gives a Passive viewer without stock access the ETF block and no stock or portfolio data", async () => {
  process.env.DATA_MODE = "db";
  viewer.mockResolvedValue({ tier: "free", preview: false, userId: "5", plan: "passive" });
  etfTop.mockResolvedValue({ groups: [{ assetClass: "equity", funds: [{ listingKey: "VWCE.XETRA", name: "Vanguard FTSE All-World", mnemonic: "VWCE", exchange: "XETRA", isin: null, assetClass: "equity", percent: 81, band: "rulesMet", incompleteData: false, evidencedMax: 90, groupsWithData: 7, applicableGroups: 7, terPct: 0.22, aumEurM: 900, aumGap: null }] }], sample: false });
  const html = renderToStaticMarkup(await Dashboard(props("en")));
  expect(html).toContain("data-investor-paths");
  expect(html).toContain("data-etf-block");
  expect(html).toContain('href="/en/etf/fund/VWCE.XETRA"');
  expect(etfChanges).toHaveBeenCalledOnce();
  expect(scores).not.toHaveBeenCalled();
  expect(portfolio).not.toHaveBeenCalled();
  expect(changes).not.toHaveBeenCalled();
  expect(html).not.toContain("data-portfolio");
});
