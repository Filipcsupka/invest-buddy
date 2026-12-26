import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Signal } from "@/engine/signals";

const universe = vi.fn();
const scores = vi.fn();
const idea = vi.fn();
const review = vi.fn();
const portfolio = vi.fn();
const heldSignals = vi.fn(async () => [] as Partial<Signal>[]);
vi.mock("@/data/held-signals", () => ({ currentHeldSignals: () => heldSignals(), currentSignals: async (_asOf: string, tickers: string[]) => {
  const rows = (await scores())?.rows ?? [];
  const explicit = await heldSignals();
  return tickers.flatMap((ticker) => {
    const row = rows.find((item: { instrument: { ticker: string } }) => item.instrument.ticker === ticker);
    if (!row) return [];
    const found = explicit.find((item) => item.symbol === ticker);
    return [{ symbol: ticker, asOf: row.result.asOf, action: found?.action ?? "WATCH", ruleHits: found?.ruleHits ?? (found?.reasons?.some((reason) => reason.startsWith("Drawdown entry:")) ? ["drawdown-size", "drawdown-relative", "drawdown-fundamentals", "drawdown-stabilised"].map((id) => ({ id, points: 0, matched: true })) : []), ratings: found?.ratings ?? { company: "Good", entry: "Good", catalyst: "Neutral" }, confirmedFields: found?.confirmedFields ?? ["epsBeat", "revenueDeclining"], unconfirmed: false, reasons: found?.reasons ?? [], trendBroken: false }];
  });
} }));
const history = vi.fn();
const viewHeader = vi.fn<() => string | null>(() => null);
// Admin is the owner only, so these tests render as the owner; viewHeader feeds the ?view=free preview header.
vi.mock("next/headers", () => ({ headers: async () => ({ get: (name: string) => name === "x-tier-preview" ? viewHeader() : null }) }));
vi.mock("@/viewer/get-viewer", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/viewer/get-viewer")>();
  return { ...real, getViewer: async () => real.resolveViewer(undefined, viewHeader(), true) };
});
const shares = vi.fn(async () => [] as { periodEnd: string; value: number }[]);
vi.mock("@/data/flag-facts", () => ({ storedShareCounts: () => shares(), storedInterestFacts: async () => ({ operatingIncome: null, interestExpense: null }) }));
const originalAdvice = process.env.ADVICE_OUTPUT;
vi.mock("@/data/store", () => ({ instrumentUniverse: () => universe(), instrumentForTicker: async (ticker: string) => (await universe()).find((item: { ticker: string }) => item.ticker === ticker.toUpperCase()) ?? null, scoreForTicker: async (ticker: string) => { const data = await scores(); return { ...data, rows: data.rows.find((item: { instrument: { ticker: string } }) => item.instrument.ticker === ticker) ?? null }; }, latestPortfolio: () => portfolio(), brokerSymbolsForOwner: async () => ({}) }));
vi.mock("@/data/score-history", () => ({ companyScoreHistory: (...args: unknown[]) => history(...args) }));
vi.mock("@/data/ideas-store", () => ({ companyIdea: () => idea(), companyReview: () => review() }));

import Company, * as page from "./page";
import { instruments } from "@/data/fixtures";
import { scoredUniverse } from "@/data/scored";
import { score } from "@/engine";
import { getMessages, type Locale } from "@/i18n";
import { dualWords } from "@/i18n/dual-score";
import { ruleGroups } from "@/i18n/rules";
import { decisionWords } from "@/i18n/ticker-decision";
import { sampleIdeas } from "@/ideas/fixtures";
import { getCompanyTabsMessages } from "@/i18n/company-tabs-messages";
import { getWatchlistMessages } from "@/i18n/watchlist-messages";

afterEach(() => { heldSignals.mockReset(); heldSignals.mockResolvedValue([]); viewHeader.mockReset(); viewHeader.mockReturnValue(null); shares.mockReset(); shares.mockResolvedValue([]); history.mockReset(); history.mockResolvedValue([]); universe.mockReset(); scores.mockReset(); idea.mockReset(); review.mockReset(); review.mockResolvedValue(null); portfolio.mockReset(); portfolio.mockResolvedValue(null); if (originalAdvice === undefined) delete process.env.ADVICE_OUTPUT; else process.env.ADVICE_OUTPUT = originalAdvice; });
const props = (ticker: string, locale = "en") => ({ params: Promise.resolve({ locale, ticker }) });
const panelOf = (html: string) => html.match(/<section[^>]*aria-labelledby="decision-title"[\s\S]*?<\/section>/)?.[0] ?? "";
const headerOf = (html: string) => html.match(/<header class="kit-company"[\s\S]*?<\/header>/)?.[0] ?? "";
const times = (html: string, text: string) => html.split(text).length - 1;
const visibleText = (html: string) => html.replace(/<span class="visually-hidden">.*?<\/span>/g, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const dbInstrument = { ticker: "ZZZZ", name: "Zed Corp", sector: "Cloud & SaaS", tier: null, source: "guide" as const };

describe("company page", () => {
  it.each(["en", "sk"] as const)("shows independent scores and dated overdue context for a held name (%s)", async (locale) => {
    history.mockResolvedValue([]);
    const [row] = await scoredUniverse();
    const instrument = { ...row.instrument, ticker: "ASML" };
    const result = { ...row.result, ticker: "ASML", ruleHits: row.result.ruleHits.map((hit) => ({ ...hit, matched: ["revenue-acceleration", "earnings"].includes(hit.id), unknown: hit.id === "accumulation" })), expiredFields: ["guidanceRaised", "guidanceCut"], lastKnown: { guidanceRaised: { value: true, basisDate: "2026-07-15", verifiedAt: "2026-10-15", sources: [{ kind: "release" as const, publishedAt: "2026-07-15", href: "https://www.sec.gov/old" }] }, guidanceCut: { value: true, basisDate: "2026-07-15", verifiedAt: "2026-07-15", sources: [] } } };
    universe.mockResolvedValue([instrument]);
    scores.mockResolvedValue({ rows: [{ instrument, result }], sample: false, lastUpdated: result.asOf, stale: false });
    portfolio.mockResolvedValue({ weights: [{ symbol: "ASML", weightPercent: 10 }] });
    heldSignals.mockResolvedValue([{ symbol: "ASML", action: "HOLD" }]);
    const html = renderToStaticMarkup(await Company(props("ASML", locale)));
    expect(html).toContain(locale === "en" ? "Company data" : "Údaje o firme");
    expect(html).toContain(locale === "en" ? "Technical score" : "Technické skóre");
    expect(html).toContain("7/10");
    expect(html).toContain("9/10");
    expect(html).toContain("0/10");
    const context = html.match(/<section[^>]*data-last-known=""[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(context).toContain(locale === "en" ? "Overdue" : "Neaktuálny údaj");
    expect(context).toContain(locale === "en" ? "Guidance cut" : "Znížený výhľad");
    expect(context).toContain(locale === "en" ? "15 Jul 2026" : "15. 7. 2026");
    expect(context).toContain("https://www.sec.gov/old");
    expect(context).toContain(locale === "en" ? "In portfolio" : "V portfóliu");
    expect(context).not.toContain("BUY");
    expect(html).toContain('data-verdict="hold"');
  });
  it.each(["en", "sk"] as const)("renders partial, met, unmet and wholly unknown evidence distinctly in the %s rule table", async (locale: Locale) => {
    const [row] = await scoredUniverse();
    const instrument = { ...row.instrument, ticker: "ASML" };
    const bars = row.result.inputs.bars.map((bar, i) => {
      const close = i % 2 ? 101 : 100;
      return { ...bar, open: close, close, high: close + 1, low: close - 1, volume: i % 2 ? 65 : 100 };
    });
    const m = getMessages(locale);
    universe.mockResolvedValue([instrument]);
    history.mockResolvedValue([]);
    for (const evidence of ["partial", "unknown", "met", "unmet"] as const) {
      const result = score({ ...row.result.inputs, ticker: "ASML", bars: evidence === "unknown" ? [] : evidence === "met" ? bars.map((bar, i) => ({ ...bar, volume: i % 2 ? 200 : 100 })) : bars, fundamentals: { ...row.result.inputs.fundamentals, epsBeat: evidence === "unknown" ? null : evidence === "met", guidanceRaised: evidence === "unmet" ? false : null, insiderOrInstitutionalAccumulation: evidence === "unmet" ? false : null } });
      scores.mockResolvedValue({ rows: [{ instrument, result }], sample: false, lastUpdated: result.asOf, stale: false });
      const html = renderToStaticMarkup(await Company(props("ASML", locale)));
      if (evidence === "unknown") {
        expect(html).toContain(m.company.insufficientNote);
        const ruleRows = [...html.matchAll(/<tr[^>]*id="rule-([^"]+)"[^>]*data-result="([^"]+)"/g)];
        expect(ruleRows.map((match) => match[1])).toEqual(ruleGroups.flatMap((group) => group.rules).map((rule) => rule.id));
        expect(ruleRows.every((match) => match[2] === "none")).toBe(true);
        continue;
      }
      for (const [id, points] of [["accumulation", 1], ["earnings", 3]] as const) {
        expect(times(html, `id="rule-${id}"`)).toBe(1);
        const ruleRow = html.match(new RegExp(`<tr[^>]*id="rule-${id}"[\\s\\S]*?</tr>`))?.[0] ?? "";
        const unknown = evidence === "partial";
        expect(result.ruleHits.find((hit) => hit.id === id)).toMatchObject({ matched: evidence === "met", unknown, points });
        expect(ruleRow).toContain(`data-result="${unknown ? "none" : evidence === "met" ? "pass" : "fail"}"`);
        const partial = id === "accumulation" ? locale === "en" ? "volume condition not met" : "podmienka objemu je nesplnená" : locale === "en" ? "EPS beat not met; guidance raised unknown" : "podmienka EPS nad odhadom je nesplnená; podmienka zvýšeného výhľadu je neznáma";
        expect(ruleRow.includes(m.status.noData)).toBe(unknown);
        expect(ruleRow.includes(partial)).toBe(unknown);
      }
    }
  });

  it("does not prebuild params from fixtures", () => {
    expect("generateStaticParams" in page).toBe(false);
  });

  it("serves a DB-only instrument that is not in the fixtures", async () => {
    expect(instruments.some((i) => i.ticker === "ZZZZ")).toBe(false);
    universe.mockResolvedValue([dbInstrument]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: null, stale: false });
    portfolio.mockResolvedValue(null);
    const meta = await page.generateMetadata(props("zzzz"));
    expect(JSON.stringify(meta)).toContain("ZZZZ");
    expect(JSON.stringify(meta)).not.toContain("sample data");
    const html = renderToStaticMarkup(await Company(props("ZZZZ")));
    expect(html).toContain("ZZZZ");
    expect(html).toContain("No data yet");
    expect(html).not.toContain("SAMPLE DATA");
  });

  it("shows the ISIN search key in the company heading", async () => {
    const identity = { ticker: "ZZZZ", eodhdCode: "ZZZZ", name: "Zed Corp", country: "USA", exchange: "US", currency: "USD", isin: "US0000000001" };
    universe.mockResolvedValue([{ ...dbInstrument, identity }]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: null, stale: false });
    const html = renderToStaticMarkup(await Company(props("ZZZZ")));
    expect(html).toContain("ZZZZ · Zed Corp · US · USD · ISIN US0000000001");
    expect(html).toContain("Copy ISIN");
  });

  it("says so when a stock has no idea yet, and does not repeat the ticker as the name", async () => {
    const [row] = await scoredUniverse();
    const instrument = { ...row.instrument, name: row.instrument.ticker };
    universe.mockResolvedValue([instrument]);
    scores.mockResolvedValue({ rows: [{ ...row, instrument }], sample: false, lastUpdated: "2026-10-08", stale: false });
    idea.mockResolvedValue(null);
    for (const [locale, text] of [["en", "No trade idea for this stock yet"], ["sk", "zatiaľ nie je žiadny obchodný nápad"]]) {
      const html = renderToStaticMarkup(await Company(props(instrument.ticker, locale)));
      expect(html).toContain(text);
      expect(html).not.toContain("title-name");
    }
    const meta = await page.generateMetadata(props(instrument.ticker));
    expect(JSON.stringify(meta)).not.toContain(`${instrument.ticker}, ${instrument.ticker}`);
    expect(meta.openGraph).not.toHaveProperty("images");
    expect(meta.twitter).not.toHaveProperty("images");
    expect(JSON.stringify(meta)).not.toContain("opengraph-image");
  });

  it("shows a dated stale notice for an old live score in both languages", async () => {
    const [row] = await scoredUniverse();
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [row], sample: false, lastUpdated: "2026-01-01", stale: true });
    idea.mockResolvedValue(null);
    for (const locale of ["en", "sk"]) {
      const html = renderToStaticMarkup(await Company(props(row.instrument.ticker, locale)));
      expect(html).toContain(locale === "en" ? "Stale since" : "Neaktuálne od");
      expect(html).not.toMatch(/SAMPLE DATA|UKÁŽKOVÉ ÚDAJE|Synthetic series|Fiktívne ceny/);
    }
  });

  it("shows the last review and the next fixed review in both languages, and hides them without data", async () => {
    const [row] = await scoredUniverse();
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [row], sample: false, lastUpdated: "2026-10-08", stale: false });
    idea.mockResolvedValue(null);
    review.mockResolvedValue({ lastReviewed: "2026-09-20", nextDue: "2026-10-20" });
    const en = renderToStaticMarkup(await Company(props(row.instrument.ticker, "en")));
    expect(en).toContain("Last reviewed");
    expect(en).toContain("20 Sept 2026");
    expect(en).toContain("Next scheduled review");
    expect(en).toContain("20 Oct 2026");
    const sk = renderToStaticMarkup(await Company(props(row.instrument.ticker, "sk")));
    expect(sk).toContain("Posledná kontrola");
    expect(sk).toContain("Ďalšia plánovaná kontrola");
    review.mockResolvedValue(null);
    const none = renderToStaticMarkup(await Company(props(row.instrument.ticker, "en")));
    expect(none).not.toContain("Last reviewed");
  });

  it("shows the score history under its paywall marker in both languages", async () => {
    const [row] = await scoredUniverse();
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [row], sample: false, lastUpdated: "2026-10-08", stale: false });
    idea.mockResolvedValue(null);
    history.mockResolvedValue([{ asOf: "2026-10-03", technical: 5, fundamentals: 6, macro: 2, total: 13, state: "Watch" }, { asOf: "2026-10-02", technical: 4, fundamentals: 6, macro: 2, total: 12, state: "Watch" }]);
    const en = renderToStaticMarkup(await Company(props(row.instrument.ticker, "en")));
    expect(en).toContain("Score history");
    expect(en).toContain('data-paywall-candidate="score-history"');
    expect(en).toContain("over 2 scan days");
    const sk = renderToStaticMarkup(await Company(props(row.instrument.ticker, "sk")));
    expect(sk).toContain("História skóre");
    history.mockResolvedValue([]);
    expect(renderToStaticMarkup(await Company(props(row.instrument.ticker, "en")))).toContain("Not enough history yet");
  });

  it("starts independent company reads while viewer-limited history is pending", async () => {
    const [row] = await scoredUniverse();
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [row], sample: false, lastUpdated: row.result.asOf, stale: false });
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    idea.mockImplementation(() => pending.then(() => null));
    review.mockImplementation(() => pending.then(() => null));
    shares.mockImplementation(() => pending.then(() => []));
    history.mockImplementation(() => pending.then(() => []));

    const rendering = Company(props(row.instrument.ticker));
    await vi.waitFor(() => {
      expect(idea).toHaveBeenCalledOnce();
      expect(review).toHaveBeenCalledOnce();
      expect(shares).toHaveBeenCalledOnce();
      expect(history).toHaveBeenCalledWith(row.instrument.ticker, null);
    });
    release();
    expect(renderToStaticMarkup(await rendering)).toContain(row.instrument.ticker);
  });

  it("shows the flags block apart from the decision and score, in both languages", async () => {
    const [row] = await scoredUniverse();
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [row], sample: false, lastUpdated: "2026-10-08", stale: false });
    idea.mockResolvedValue(null);
    shares.mockResolvedValue([{ periodEnd: "2025-09-30", value: 100_000_000 }, { periodEnd: "2026-09-30", value: 125_000_000 }]);
    const en = renderToStaticMarkup(await Company(props(row.instrument.ticker, "en")));
    expect(en).toContain('data-flags=""');
    expect(en).toContain("Share count growth: Flagged");
    expect(en).toContain("+25.0%");
    expect(en).toContain("Short interest: No data");
    expect(en).toContain("Interest cover: No data");
    expect(en.indexOf('id="decision-title"')).toBeLessThan(en.indexOf('data-flags=""'));
    const sk = renderToStaticMarkup(await Company(props(row.instrument.ticker, "sk")));
    expect(sk).toContain("Rast počtu akcií: Upozornenie");
    expect(sk).toContain("Krátke pozície: Bez údajov");
    expect(sk).toContain("Nejde o osobné investičné poradenstvo.");
    // The flags do not change the rendered score.
    shares.mockResolvedValue([]);
    const bare = renderToStaticMarkup(await Company(props(row.instrument.ticker, "en")));
    expect(bare).toContain("Share count growth: No data");
    expect(headerOf(bare)).toContain('data-score="data"');
    expect(headerOf(bare)).toBe(headerOf(en));
    expect(panelOf(bare)).toBe(panelOf(en));
  });

  it("404s a ticker missing from the universe, even if it is a fixture ticker", async () => {
    universe.mockResolvedValue([dbInstrument]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: null, stale: false });
    await expect(Company(props("NVDA"))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    await expect(Company(props("ZZZZ", "xx"))).rejects.toThrow(/404|NOT_FOUND/);
  });

  it("builds prev/next links from the universe and wraps around", async () => {
    const list = [dbInstrument, { ...dbInstrument, ticker: "YYYY", name: "Why" }, { ...dbInstrument, ticker: "XXXX", name: "Ex" }];
    const rows = (await scoredUniverse()).slice(0, 1).map((r) => ({ ...r, instrument: list[0] }));
    universe.mockResolvedValue(list);
    scores.mockResolvedValue({ rows, sample: false, lastUpdated: "2026-01-01", stale: false });
    portfolio.mockResolvedValue(null);
    const html = renderToStaticMarkup(await Company(props("ZZZZ")));
    expect(html).toContain('href="/en/company/XXXX"');
    expect(html).toContain('href="/en/company/YYYY"');
  });

  async function render(opts: { sample: boolean; locale?: string; idea?: unknown; advice?: boolean }) {
    process.env.ADVICE_OUTPUT = opts.advice === false ? "off" : "on";
    const rows = (await scoredUniverse()).slice(0, 1);
    universe.mockResolvedValue([rows[0].instrument]);
    scores.mockResolvedValue({ rows, sample: opts.sample, lastUpdated: "2026-10-05", stale: false });
    idea.mockResolvedValue(opts.idea ?? null);
    portfolio.mockResolvedValue(null);
    return renderToStaticMarkup(await Company(props(rows[0].instrument.ticker, opts.locale)));
  }

  it("marks published holdings and describes lower states without a purchase signal", async () => {
    const [row] = await scoredUniverse();
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [{ ...row, result: { ...row.result, state: "Ignore", total: 6 } }], sample: false, lastUpdated: "2026-10-05", stale: false });
    idea.mockResolvedValue(null);
    portfolio.mockResolvedValue({ weights: [{ symbol: row.instrument.ticker, weightPercent: 12 }] });
    const html = renderToStaticMarkup(await Company(props(row.instrument.ticker, "sk")));
    expect(html).toContain("V portfóliu");
    expect(html).toContain("Sledovať");
    expect(html).not.toContain("12 %");
    portfolio.mockResolvedValue(null);
    expect(renderToStaticMarkup(await Company(props(row.instrument.ticker, "sk")))).not.toContain("V portfóliu");
  });

  it.each(["Setup met (>=18)", "Watch"] as const)("keeps the plain held badge in %s without a stored idea", async (state) => {
    const [row] = await scoredUniverse();
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [{ ...row, result: { ...row.result, state } }], sample: false, lastUpdated: row.result.asOf, stale: false });
    idea.mockResolvedValue(null);
    portfolio.mockResolvedValue({ weights: [{ symbol: row.instrument.ticker, weightPercent: 12 }] });
    const html = renderToStaticMarkup(await Company(props(row.instrument.ticker)));
    expect(times(headerOf(html), 'class="kit-flag"')).toBe(1);
    expect(visibleText(headerOf(html))).toContain("In portfolio");
    expect(html).not.toContain("no signal for another purchase");
  });

  it.each(["on", "off"])("uses the current held drawdown Buy without a stored idea with advice %s", async (advice) => {
    process.env.ADVICE_OUTPUT = advice;
    const [row] = await scoredUniverse();
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [{ ...row, result: { ...row.result, state: "Watch", total: 15 } }], sample: false, lastUpdated: row.result.asOf, stale: false });
    idea.mockResolvedValue(null);
    heldSignals.mockResolvedValue([{ symbol: row.instrument.ticker, action: "ADD", reasons: ["Drawdown entry: 252-session drop"] }]);
    portfolio.mockResolvedValue({ weights: [{ symbol: row.instrument.ticker, weightPercent: 12 }] });
    const html = renderToStaticMarkup(await Company(props(row.instrument.ticker)));
    expect(times(headerOf(html), 'class="kit-flag"')).toBe(1);
    expect(visibleText(headerOf(html))).toContain("In portfolio");
    expect(html).toContain(advice === "on" ? "Buy" : "Conditions met");
    expect(html).toContain("Drawdown entry");
    expect(html).not.toContain("no signal for another purchase");
    expect(html).toContain('data-verdict="buy"');
    expect(html).toContain('data-path="drawdown" data-check="met"');
  });

  it("shows failed Data checks for a rejected drawdown", async () => {
    const [row] = await scoredUniverse();
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [{ ...row, result: { ...row.result, state: "Ignore", total: 7, evidencedMax: 25, ruleHits: row.result.ruleHits.map((hit) => ({ ...hit, matched: false })) } }], sample: false, lastUpdated: row.result.asOf, stale: false });
    heldSignals.mockResolvedValue([{ symbol: row.instrument.ticker, action: "WATCH", ruleHits: ["drawdown-size", "drawdown-relative", "drawdown-fundamentals", "drawdown-stabilised"].map((id) => ({ id, points: 0, matched: true })) }]);
    const html = renderToStaticMarkup(await Company(props(row.instrument.ticker)));
    const visible = panelOf(html).split("<details")[0];
    expect(visible).toContain("Company data at least 6/10: Not met (0/10)");
    expect(html).toContain('data-verdict="watch"');
  });

  it.each([["en", "No signal yet (collect-only list)"], ["sk", "Zatiaľ bez signálu (iba zber údajov)"]] as const)("labels a collect-only name without a signal in the header, panel, idea and metadata (%s)", async (locale, label) => {
    const [row] = await scoredUniverse();
    const insufficient = decisionWords(locale).verdict.insufficient;
    const instrument = { ...row.instrument, list: "extended" };
    universe.mockResolvedValue([instrument]);
    idea.mockResolvedValue({ idea: sampleIdeas[0], sample: false });
    for (const rows of [[], [{ instrument, result: { ...row.result, asOf: "" } }]]) {
      scores.mockResolvedValue({ rows, sample: false, lastUpdated: null, stale: false });
      const html = renderToStaticMarkup(await Company(props(instrument.ticker, locale)));
      expect(headerOf(html)).toContain(`class="kit-chip-label">${label}</span>`);
      expect(headerOf(html)).toContain(`${instrument.ticker}: ${label}.`);
      expect(panelOf(html)).toContain(`: ${label}</h2>`);
      if (rows.length) expect(html.slice(html.indexOf('id="idea"'))).toContain(`<p>${label}</p>`);
      expect(html).not.toContain(insufficient);
      const meta = await page.generateMetadata(props(instrument.ticker, locale));
      expect(String(meta.title)).toContain(label);
      expect(meta.description).toBe(`${instrument.ticker}: ${label}.`);
    }
    universe.mockResolvedValue([{ ...instrument, list: "core" }]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: null, stale: false });
    const core = renderToStaticMarkup(await Company(props(instrument.ticker, locale)));
    expect(headerOf(core)).toContain(insufficient);
    expect(core).not.toContain(label);
  });

  it.each(["en", "sk"] as const)("keeps the assessment of a trend Buy with partial technical evidence in line with the chip (%s)", async (locale) => {
    process.env.ADVICE_OUTPUT = "on";
    const [row] = await scoredUniverse();
    const ruleHits = row.result.ruleHits.map((hit) => ({ ...hit, matched: hit.id !== "dip", unknown: hit.id === "dip" }));
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [{ ...row, result: { ...row.result, state: "Setup met (>=18)", ruleHits } }], sample: false, lastUpdated: row.result.asOf, stale: false });
    idea.mockResolvedValue(null);
    const assessment = async (action: Signal["action"]) => {
      heldSignals.mockResolvedValue([{ symbol: row.instrument.ticker, action }]);
      const header = headerOf(renderToStaticMarkup(await Company(props(row.instrument.ticker, locale))));
      return { header, text: header.match(/data-score-assessment=""[\s\S]*?<p>(.*?)<\/p>/)?.[1] };
    };
    const incomplete = locale === "en" ? "Company data is confirmed. Technical evidence is incomplete (8/10)." : "Údaje o firme sú potvrdené. Technické údaje nie sú úplné (8/10).";
    const buy = await assessment("START_POSITION");
    expect(buy.header).toContain(locale === "en" ? "Buy · Trend setup" : "Kúpiť · Vstup v trende");
    expect(buy.text).toBe(incomplete);
    expect((await assessment("WATCH")).text).toBe(`${incomplete} ${locale === "en" ? "Entry is not confirmed." : "Vstup nie je potvrdený."}`);
  });

  it.each(["en", "sk"] as const)("renders one company header with one score pair and one verdict chip (%s)", async (locale) => {
    const html = await render({ sample: false, locale });
    const w = dualWords(locale);
    expect(times(html, "<h1")).toBe(1);
    expect(times(html, 'class="kit-scorepair"')).toBe(1);
    expect(times(headerOf(html), 'class="kit-chip"')).toBe(1);
    expect(times(headerOf(html), 'class="kit-flag"')).toBe(0);
    expect(html).toContain('id="score-disclaimer"');
    for (const name of [w.data, w.technical]) {
      const meters = headerOf(html).match(new RegExp(`<span[^>]*role="meter" aria-label="${name}"[^>]*>`, "g")) ?? [];
      expect(meters).toHaveLength(1);
      expect(meters[0]).toContain('aria-describedby="score-disclaimer"');
    }
    for (const name of [w.dataCoverage, w.technicalCoverage]) expect(times(headerOf(html), `role="img" aria-label="${name}: `)).toBe(1);
  });

  describe("decision header", () => {
    async function renderStatus(opts: { locale?: string; advice: boolean; state?: "Setup met (>=18)" | "Ignore"; unknown?: string[] }) {
      process.env.ADVICE_OUTPUT = opts.advice ? "on" : "off";
      const [row] = await scoredUniverse();
      const unknown = opts.unknown ?? [];
      const ruleHits = row.result.ruleHits.map((hit) => (unknown.includes(hit.id) ? { ...hit, matched: false, unknown: true } : hit));
      const result = { ...row.result, state: opts.state ?? "Setup met (>=18)", total: 19, ruleHits };
      universe.mockResolvedValue([row.instrument]);
      scores.mockResolvedValue({ rows: [{ ...row, result }], sample: false, lastUpdated: "2026-10-05", stale: false });
      idea.mockResolvedValue(null);
      portfolio.mockResolvedValue(null);
      heldSignals.mockResolvedValue([{ symbol: row.instrument.ticker, action: "START_POSITION" }]);
      return renderToStaticMarkup(await Company(props(row.instrument.ticker, opts.locale)));
    }

    it("puts the decision first and gates Buy wording", async () => {
      for (const [locale, off, on] of [["en", "Conditions met", "Buy zone"], ["sk", "Podmienky splnené", "Nákupná zóna"]]) {
        const html = await renderStatus({ locale, advice: false });
        expect(html.indexOf('aria-labelledby="decision-title"')).toBeGreaterThan(-1);
        expect(html.indexOf('id="decision-title"')).toBeLessThan(html.indexOf('id="rules"'));
        expect(html).toContain(off);
        expect(html).not.toContain(on);
        expect((await renderStatus({ locale, advice: true }))).not.toContain(on);
      }
    });

    it.each(["en", "sk"] as const)("links the section tabs to headings in page order and stars the ticker (%s)", async (locale) => {
      const html = await renderStatus({ locale, advice: false });
      const t = getCompanyTabsMessages(locale);
      const nav = html.slice(html.indexOf('class="kit-tabs co-tabs"'), html.indexOf("</nav>", html.indexOf('class="kit-tabs co-tabs"')));
      const links = [...nav.matchAll(/href="#([a-z]+)"[^>]*>([^<]+)</g)];
      expect(links.map((link) => link[2])).toEqual(Object.values(t.tabs));
      const positions = links.map((link) => html.indexOf(` id="${link[1]}"`));
      expect(positions.every((position) => position > 0)).toBe(true);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      expect(nav.match(/aria-current="location"/g)).toHaveLength(1);
      const [row] = await scoredUniverse();
      expect(html.slice(0, html.indexOf("</header>"))).toContain(`aria-label="${getWatchlistMessages(locale).star.replace("{ticker}", row.instrument.ticker)}"`);
    });

    it("shows no data instead of 0 for unknown rules in the table", async () => {
      const html = await renderStatus({ advice: false, unknown: ["catalyst", "macro-data"] });
      expect(html).toContain('id="rule-catalyst"');
      expect(html).toContain("Evidence coverage");
      const row = (id: string) => html.match(new RegExp(`<tr[^>]*id="rule-${id}"[\\s\\S]*?</tr>`))?.[0] ?? "";
      for (const id of ["catalyst", "macro-data"]) {
        expect(row(id)).toContain("no data");
        expect(row(id)).not.toMatch(/rule-points[^"]*">0/);
      }
      expect(html).toContain("verified catalyst 2");
      expect(html).not.toContain("mark-block is-unknown");
    });
  });

  describe("sources", () => {
    const RELEASE = "https://www.sec.gov/Archives/edgar/data/1/ex99.htm";
    async function renderWith(locale: string) {
      const [row] = await scoredUniverse();
      const f = { ...row.result.inputs.fundamentals, guidanceRaised: true, epsBeat: true, productCatalyst: null };
      const result = { ...row.result, inputs: { ...row.result.inputs, fundamentals: f }, agreement: { epsBeat: "data_rule", guidanceRaised: "verified_single" },
        sources: { epsBeat: [{ kind: "alphavantage", href: null, publishedAt: "2026-08-26" }], guidanceRaised: [{ kind: "release", href: RELEASE, publishedAt: "2026-08-26" }] } };
      universe.mockResolvedValue([row.instrument]);
      scores.mockResolvedValue({ rows: [{ ...row, result }], sample: false, lastUpdated: "2026-10-05", stale: false });
      idea.mockResolvedValue(null);
      portfolio.mockResolvedValue(null);
      return renderToStaticMarkup(await Company(props(row.instrument.ticker, locale)));
    }
    it("shows a source under each rule and input, a link only for the stored release, and the summary", async () => {
      const html = await renderWith("en");
      expect(html).toContain("Source: ");
      expect(html).toContain(`href="${RELEASE}"`);
      expect(html).toContain('rel="noopener noreferrer"');
      expect(html).toContain("Alpha Vantage earnings data");
      expect(html).not.toMatch(/href="https:\/\/www\.alphavantage/);
      expect(html).toContain("Own price bars");
      expect(html).toContain("No source yet");
      expect(html).toContain("Data sources: ");
      expect(html.match(/class="[^"]*\brule-src\b/g)).toHaveLength(10);
      expect(html.match(/class="input-src"/g)).toHaveLength(15);
    });
    it("renders in Slovak", async () => {
      const html = await renderWith("sk");
      expect(html).toContain("Zdroj: ");
      expect(html).toContain("Zatiaľ bez zdroja");
      expect(html).toContain("Zdroje údajov: ");
      expect(html).toContain("otvorí sa na novej karte");
    });
  });

  describe("price chart wording", () => {
    it("never shows the synthetic wording on database data", async () => {
      for (const locale of ["en", "sk"]) {
        const html = await render({ sample: false, locale });
        expect(html).not.toMatch(/Synthetic series|Fiktívne ceny|illustration only/);
        expect(html).toContain(locale === "en" ? "Daily closes, last 100 sessions" : "Denné záverečné ceny");
      }
    });
    it("keeps it on fixture data", async () => {
      const html = await render({ sample: true });
      expect(html).toContain("Price, last 100 sessions");
      expect(html).toContain("Synthetic series, for illustration only.");
    });
  });

  describe("tiers", () => {
    const rows = [{ asOf: "2026-10-03", technical: 5, fundamentals: 6, macro: 2, total: 13, state: "Watch" }];
    async function setup() {
      const [row] = await scoredUniverse();
      universe.mockResolvedValue([row.instrument]);
      scores.mockResolvedValue({ rows: [row], sample: false, lastUpdated: "2026-10-08", stale: false });
      idea.mockResolvedValue({ idea: sampleIdeas[0], sample: false });
      history.mockResolvedValue(rows);
      return row.instrument.ticker;
    }
    it("shows an admin everything with Paid badges on score history and the idea card, at full depth", async () => {
      const ticker = await setup();
      const html = renderToStaticMarkup(await Company(props(ticker)));
      expect(html).toContain('data-tier-badge="score-history"');
      expect(html).toContain('data-tier-badge="idea-card"');
      expect(html).not.toContain("data-tier-lock");
      expect(html).not.toContain("data-tier-note");
      expect(history).toHaveBeenCalledWith(ticker, null);
    });
    it("blocks the owner's free preview from company scores", async () => {
      const ticker = await setup();
      viewHeader.mockReturnValue("free");
      await expect(Company(props(ticker))).rejects.toThrow(/404|NOT_FOUND/);
      expect(history).not.toHaveBeenCalled();
    });
  });

  describe("latest idea card", () => {
    const [add, watch] = sampleIdeas;
    const withIdea = (i: typeof add, extra = {}) => ({ idea: { ...i, ...extra }, sample: false });
    it.each(["en", "sk"] as const)("shows the drawdown state and engine checks when the add score passes (%s)", async (locale) => {
      process.env.ADVICE_OUTPUT = "on";
      const [row] = await scoredUniverse();
      universe.mockResolvedValue([row.instrument]);
      scores.mockResolvedValue({ rows: [{ ...row, result: { ...row.result, state: "Watch", total: 15 } }], sample: false, lastUpdated: row.result.asOf, stale: false });
      idea.mockResolvedValue({ ...withIdea(add), drawdownEntry: true });
      heldSignals.mockResolvedValue([{ symbol: row.instrument.ticker, action: "ADD", reasons: ["Drawdown entry: 252-session drop"], ruleHits: [
        { id: "drawdown-size", points: 0, matched: true, metrics: { drop52: 25.5, drop63: 16 } },
        { id: "drawdown-relative", points: 0, matched: true, metrics: { excess52: 4.5, excess63: 3, benchmark52: "sector", benchmark63: "SPY" } },
        { id: "drawdown-fundamentals", points: 0, matched: true, metrics: { revenueKnown: true, positives: 3, confirmedFields: 4 } },
        { id: "drawdown-stabilised", points: 0, matched: true, metrics: { higherLow: true, aboveMa20: 2.5 } },
      ] }]);
      const html = renderToStaticMarkup(await Company(props(row.instrument.ticker, locale)));
      const label = locale === "en" ? "Buy · Drawdown entry" : "Kúpiť · Vstup po poklese";
      expect(html).toContain(label);
      expect(html).not.toContain(locale === "en" ? "Conditions met" : "Podmienky splnené");
      expect(html).toContain('data-verdict="buy"');
      expect(html).toContain('data-path="drawdown" data-check="met"');
      const summary = html.match(/<p class="seo-summary"[^>]*>(.*?)<\/p>/)?.[1];
      expect(summary).toContain(locale === "en" ? "meets the drawdown entry" : "spĺňa podmienky vstupu po poklese");
      expect(summary).not.toContain(locale === "en" ? "Not now" : "Teraz nie");
      expect(JSON.stringify(await page.generateMetadata(props(row.instrument.ticker, locale)))).toContain(label);
      expect(summary).toBe(locale === "en" ? `${row.instrument.ticker} meets the drawdown entry.` : `${row.instrument.ticker} spĺňa podmienky vstupu po poklese.`);
      expect(times(html, summary!)).toBe(1);
      const [beforeChecks, foldedChecks] = panelOf(html).split("<details");
      const figures = locale === "en" ? ["25.5", "4.5", "3 positive", "Higher low"] : ["25,5", "4,5", "Počet priaznivých zistení: 3", "Vyššie minimum"];
      for (const figure of figures) {
        expect(times(foldedChecks, figure)).toBe(1);
        expect(times(visibleText(html), figure)).toBe(1);
      }
      expect(visibleText(headerOf(html) + beforeChecks)).not.toMatch(/confirmed revenue|fresh positive|stabilisation|percentage points|tržby sú potvrdené|priaznivých zistení|stabilizova|p\. b\./i);
      const checkRows = [...panelOf(html).matchAll(/<li[^>]*>(.*?)<\/li>/g)].map((match) => match[1]);
      expect(html).toContain(locale === "en" ? "Company data" : "Údaje o firme");
      for (const text of locale === "en"
        ? ["25.5%", "4.5 pp", "Revenue confirmed not declining", "3 positive", "Higher low"]
        : ["25,5 %", "4,5 p. b.", "Potvrdené, že tržby neklesajú", "Počet priaznivých zistení: 3", "Vyššie minimum"]) expect(times(checkRows.join("\n"), text)).toBe(1);
      const checks = decisionWords(locale).checks;
      const ids = ["company", "entry", "confirmed", "data-strength", "data-coverage", "technical-core", "trend", "drawdown-size", "drawdown-relative", "drawdown-fundamentals", "drawdown-stabilised"] as const;
      expect(checkRows).toHaveLength(ids.length);
      const rowIds = checkRows.map((text) => ids.find((id) => text.startsWith(`${checks[id]}: `)) ?? text);
      expect(rowIds.sort()).toEqual([...ids].sort());
    });
    it.each(["en", "sk"])("shows the holding badge beside a Buy signal (%s)", async (locale) => {
      process.env.ADVICE_OUTPUT = "on";
      const [row] = await scoredUniverse();
      universe.mockResolvedValue([row.instrument]);
      scores.mockResolvedValue({ rows: [row], sample: false, lastUpdated: row.result.asOf, stale: false });
      idea.mockResolvedValue(withIdea(add));
      portfolio.mockResolvedValue({ weights: [{ symbol: row.instrument.ticker, weightPercent: 10 }] });
      const html = renderToStaticMarkup(await Company(props(row.instrument.ticker, locale)));
      expect(html).toContain(locale === "en" ? "Buy" : "Kúpiť");
      expect(html).toContain(locale === "en" ? "In portfolio" : "V portfóliu");
    });
    it.each(["en", "sk"])("shows only rule state and evidence when advice is off in %s", async (locale) => {
      const html = await render({ sample: false, locale, idea: withIdea(add), advice: false });
      expect(html).toContain(locale === "en" ? "Evidence" : "Podklady");
      expect(html).toContain('href="https://example.com/nvda-release"');
      expect(html).toContain("Sample earnings release · example.com");
      expect(html).not.toMatch(/Add about|Add 1\/3|Start position|Amount now|Opportunity cost|Prikúpiť|Otvoriť pozíciu|Príležitosť/);
      expect(html).not.toContain("data-action=");
      expect(html).not.toContain("data-tier=");
    });
    it("shows a WATCH idea with plan, badges and date", async () => {
      const html = await render({ sample: false, idea: withIdea(watch) });
      expect(html).toContain("Latest trade idea");
      expect(html).toContain("AMD - Watch");
      expect(html).toContain("UNCONFIRMED");
      expect(html).toContain("Carried data from");
      expect(html).toContain("Opportunity cost");
      expect(html).toContain("Idea of ");
    });
    it("shows START_POSITION with only the evidence links stored in the idea", async () => {
      const html = await render({ sample: false, idea: withIdea(add, { action: "START_POSITION" }) });
      expect(html).toContain("Buy");
      expect(html).toContain('href="https://example.com/nvda-release"');
      expect(html.match(/href="https:\/\/example\.com/g)).toHaveLength(2);
    });
    it("shows an empty-state line, no card, when there is no idea to show (HOLD is filtered by companyIdea)", async () => {
      const html = await render({ sample: false, idea: null });
      expect(html).toContain("No trade idea for this stock yet");
      expect(html).not.toContain("Informational screening output");
    });
    it("shows no EUR amount in public action output", async () => {
      const html = await render({ sample: false, idea: withIdea(add) });
      expect(html).toContain("NVDA - Buy - 1/3");
      expect(html).not.toMatch(/EUR|€|Amount now/);
    });
    it("renders in Slovak", async () => {
      const html = await render({ sample: false, locale: "sk", idea: withIdea(add) });
      expect(html).toContain("Najnovší obchodný nápad");
      expect(html).toContain("Čo sa stalo");
    });
  });
});

describe("company page SEO text", () => {
  it("builds title and description from the current verdict in each locale and shows the same summary", async () => {
    const [row] = await scoredUniverse();
    universe.mockResolvedValue([row.instrument]);
    scores.mockResolvedValue({ rows: [row], sample: false, lastUpdated: row.result.asOf, stale: false });
    idea.mockResolvedValue(null);
    for (const [locale, verdict] of [["en", "Watch"], ["sk", "Sledovať"]] as const) {
      const meta = await page.generateMetadata(props(row.instrument.ticker, locale));
      expect(String(meta.title)).toContain(verdict);
      expect(meta.description).toContain(row.instrument.ticker);
      expect(meta.description).not.toMatch(/\b(buy|sell|recommend|kúpiť|predať|odporúč)/i);
      const html = renderToStaticMarkup(await Company(props(row.instrument.ticker, locale)));
      expect(html).toContain("data-seo-summary");
      expect(html).toContain(verdict);
    }
  });
  it("refuses metadata and the page before any instrument read for a viewer without the stock area", async () => {
    vi.stubEnv("DATA_MODE", "db");
    viewHeader.mockReturnValue("free");
    universe.mockResolvedValue([dbInstrument]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: null, stale: false });
    try {
      await expect(page.generateMetadata(props("ZZZZ"))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
      await expect(Company(props("ZZZZ"))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
      expect(universe).not.toHaveBeenCalled();
      expect(scores).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); }
  });
  it("shows Insufficient data across metadata and the page when the ticker has no score", async () => {
    universe.mockResolvedValue([dbInstrument]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: null, stale: false });
    const meta = await page.generateMetadata(props("ZZZZ"));
    expect(meta.description).toContain("ZZZZ lacks valid evidence for a current verdict");
    const html = renderToStaticMarkup(await Company(props("ZZZZ")));
    expect(html).toContain("Insufficient data");
    expect(html).toContain("data-seo-summary");
  });
});
