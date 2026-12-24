import { renderToStaticMarkup } from "react-dom/server";
import type { Signal } from "@/engine/signals";
import type { Viewer } from "@/viewer/viewer";

const who = vi.hoisted(() => ({ viewer: { tier: "admin", preview: false, owner: true, userId: "owner" } as Viewer }));
// These content tests render through an entitled owner session; access denial is tested separately.
vi.mock("@/viewer/get-viewer", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/viewer/get-viewer")>(),
  getViewer: async () => who.viewer,
}));

import { afterEach, describe, expect, it, vi } from "vitest";
import { scoredUniverse } from "@/data/scored";
import { toRankRow } from "@/components/view-model";
import { priceTone } from "@/heatmap/price-tone";
import { getHeatmapMessages } from "@/i18n/heatmap-messages";
import { getTreemapMessages } from "@/heatmap/treemap-messages";

const scores = vi.fn();
const caps = vi.fn(async (tickers: string[]) => new Map(tickers.map((ticker, index) => [ticker, (index + 1) * 1e9])));
vi.mock("@/db/market-cap", () => ({ latestMarketCaps: (tickers: string[]) => caps(tickers) }));
const revenues = vi.fn<(tickers: readonly string[]) => Promise<Map<string, number>>>(async () => new Map());
vi.mock("@/db/sec-revenue", () => ({ latestAnnualRevenues: (tickers: readonly string[]) => revenues(tickers) }));
vi.mock("@/data/store", () => ({ latestScores: () => scores(), latestPortfolio: async () => ({ weights: [{ symbol: "NVDA", weightPercent: 10 }] }) }));
const signals = vi.fn<(asOf: string, tickers: string[], held: string[]) => Promise<Partial<Signal>[]>>(async () => []);
vi.mock("@/data/held-signals", () => ({ currentSignals: (asOf: string, tickers: string[], held: string[]) => signals(asOf, tickers, held) }));
import Heatmap, * as page from "./page";

const props = (locale: string, metric?: string, sort?: string) => ({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ ...(metric ? { metric } : {}), ...(sort ? { sort } : {}) }) });
afterEach(() => { scores.mockReset(); caps.mockClear(); revenues.mockReset(); revenues.mockImplementation(async () => new Map()); vi.unstubAllEnvs(); });

const leaves = (value: unknown): string[] => (typeof value === "string" ? [value] : Object.values(value as object).flatMap(leaves));

describe("sector heat map page", () => {
  it.each([["en", "Sector map", "Colour by"], ["sk", "Heatmapa", "Farba podľa"]])("renders sectors with text values in %s", async (locale, title, toggle) => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: true, lastUpdated: rows[0].result.asOf, stale: false });
    const html = renderToStaticMarkup(await Heatmap(props(locale)));
    expect(html).toContain(title);
    expect(html).toContain(toggle);
    expect(html).toContain(`href="/${locale}/company/${rows[0].instrument.ticker}"`);
    expect(html).toMatch(/[+−-]\d+[.,]\d\s?%/);
    expect(html).toContain(`href="/${locale}/heatmap?metric=3m"`);
    expect(html).toContain('aria-current="true"');
  });

  it("switches the metric from the query and ignores unknown values", async () => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: true, lastUpdated: rows[0].result.asOf, stale: false });
    const rules = renderToStaticMarkup(await Heatmap(props("en", "rules")));
    expect(rules).toContain(getHeatmapMessages("en").noteRules);
    expect(rules).not.toContain("+");
    const bad = renderToStaticMarkup(await Heatmap(props("en", "zzz")));
    expect(bad).toContain(getHeatmapMessages("en").note1m);
  });

  it("keeps value sorting in metric links", async () => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: true, lastUpdated: rows[0].result.asOf, stale: false });
    const html = renderToStaticMarkup(await Heatmap(props("en", "3m", "value")));
    expect(html).toContain('href="/en/heatmap?metric=1m&amp;sort=value"');
    expect(html).toContain('aria-current="true"');
  });

  it.each(["en", "sk"] as const)("sizes the treemap by market cap for the owner and equally without stored caps or revenue (%s)", async (locale) => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: true, lastUpdated: rows[0].result.asOf, stale: false });
    const copy = getTreemapMessages(locale);
    vi.stubEnv("MARKETS_VIEWS", "off");
    const equal = renderToStaticMarkup(await Heatmap(props(locale)));
    expect(caps).not.toHaveBeenCalled();
    expect(equal).toContain(copy.title);
    expect(equal).toContain(copy.equal.legend);
    expect(equal).not.toContain(copy.columns.marketCap);
    vi.stubEnv("MARKETS_VIEWS", "on");
    const sized = renderToStaticMarkup(await Heatmap(props(locale)));
    expect(caps).toHaveBeenCalledExactlyOnceWith(rows.map((row) => row.instrument.ticker));
    expect(sized).toContain(copy.legend);
    expect(sized).toContain(copy.columns.marketCap);
    caps.mockResolvedValueOnce(new Map());
    expect(renderToStaticMarkup(await Heatmap(props(locale)))).toContain(copy.equal.legend);
  });

  it.each(["en", "sk"] as const)("sizes the treemap by SEC annual revenue for a viewer without market caps (%s)", async (locale) => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: false, lastUpdated: rows[0].result.asOf, stale: false });
    vi.stubEnv("MARKETS_VIEWS", "on");
    vi.stubEnv("DATA_MODE", "db");
    revenues.mockImplementation(async (tickers) => new Map(tickers.slice(1).map((ticker, index) => [ticker, (index + 1) * 1e9])));
    const copy = getHeatmapMessages(locale).treemapRevenue;
    const saved = who.viewer;
    who.viewer = { tier: "paid", preview: false, userId: "2", plan: "plus" };
    try {
      const html = renderToStaticMarkup(await Heatmap(props(locale)));
      expect(caps).not.toHaveBeenCalled();
      expect(revenues).toHaveBeenCalledExactlyOnceWith(rows.map((row) => row.instrument.ticker));
      const map = html.slice(html.indexOf('id="sector-treemap"'), html.indexOf("</details>"));
      expect(map).toContain(copy.legend);
      expect(map).toContain(copy.missing.replace("{n}", "1"));
      expect(map).toContain(copy.column);
      expect(map).not.toMatch(/market cap|kapitaliz/i);
      const areas = [...map.matchAll(/<\/title><rect x="[^"]+" y="[^"]+" width="([^"]+)" height="([^"]+)"/g)].map((rect) => Number(rect[1]) * Number(rect[2]));
      expect(areas).toHaveLength(rows.length);
      expect(Math.max(...areas) / Math.min(...areas)).toBeGreaterThan(5);
    } finally { who.viewer = saved; }
  });

  it("keeps market cap sizing for the owner when revenue is stored too", async () => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: false, lastUpdated: rows[0].result.asOf, stale: false });
    vi.stubEnv("MARKETS_VIEWS", "on");
    vi.stubEnv("DATA_MODE", "db");
    revenues.mockImplementation(async (tickers) => new Map(tickers.map((ticker) => [ticker, 1e9])));
    const html = renderToStaticMarkup(await Heatmap(props("en")));
    expect(html).toContain(getTreemapMessages("en").legend);
    expect(html).not.toContain(getHeatmapMessages("en").treemapRevenue.legend);
  });

  it("renders the cap-sized map for the owner without the SEC query, and reads revenue once no cap can size it", async () => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: false, lastUpdated: rows[0].result.asOf, stale: false });
    vi.stubEnv("MARKETS_VIEWS", "on");
    vi.stubEnv("DATA_MODE", "db");
    revenues.mockRejectedValue(new Error("SEC facts unavailable"));
    const html = renderToStaticMarkup(await Heatmap(props("en")));
    expect(html).toContain(getTreemapMessages("en").legend);
    expect(revenues).not.toHaveBeenCalled();
    revenues.mockImplementation(async (tickers) => new Map(tickers.map((ticker) => [ticker, 1e9])));
    for (const unusable of [new Map<string, number>(), new Map([[rows[0].instrument.ticker, 0]])]) {
      caps.mockResolvedValueOnce(unusable);
      expect(renderToStaticMarkup(await Heatmap(props("en")))).toContain(getHeatmapMessages("en").treemapRevenue.legend);
    }
    expect(revenues).toHaveBeenCalledTimes(2);
  });

  it("reads no stored revenue in fixture mode and draws equal tiles", async () => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: true, lastUpdated: rows[0].result.asOf, stale: false });
    vi.stubEnv("MARKETS_VIEWS", "off");
    vi.stubEnv("DATA_MODE", "fixture");
    revenues.mockImplementation(async (tickers) => new Map(tickers.map((ticker) => [ticker, 1e9])));
    const html = renderToStaticMarkup(await Heatmap(props("en")));
    expect(revenues).not.toHaveBeenCalled();
    expect(html).toContain(getTreemapMessages("en").equal.legend);
  });

  it.each([
    ["a Plus account", { tier: "paid", preview: false, userId: "2", plan: "plus" }],
    ["a trial account", { tier: "paid", preview: false, userId: "3", plan: "trial" }],
  ] as [string, Viewer][])("draws equal tiles with no market cap figure for %s when no revenue is stored", async (_name, viewer) => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: true, lastUpdated: rows[0].result.asOf, stale: false });
    vi.stubEnv("MARKETS_VIEWS", "on");
    const copy = getTreemapMessages("en");
    const saved = who.viewer;
    who.viewer = viewer;
    try {
      const html = renderToStaticMarkup(await Heatmap(props("en")));
      expect(caps).not.toHaveBeenCalled();
      expect(html).toContain(copy.equal.legend);
      expect(html).not.toContain(copy.columns.marketCap);
      expect(html.slice(html.indexOf('id="sector-treemap"'), html.indexOf("</details>"))).not.toMatch(/USD|market cap/i);
      const areas = [...html.matchAll(/<\/title><rect x="[^"]+" y="[^"]+" width="([^"]+)" height="([^"]+)"/g)].map((rect) => Number(rect[1]) * Number(rect[2]));
      expect(areas).toHaveLength(rows.length);
      for (const area of areas) expect(Math.abs(area / (700_000 / rows.length) - 1)).toBeLessThan(0.02);
    } finally { who.viewer = saved; }
  });

  it("colours the treemap by the verdict the stock screen shows", async () => {
    const rows = await scoredUniverse();
    scores.mockResolvedValue({ rows, sample: true, lastUpdated: rows[0].result.asOf, stale: false });
    const html = renderToStaticMarkup(await Heatmap(props("en")));
    expect(signals).toHaveBeenLastCalledWith(rows[0].result.asOf, rows.map((row) => row.instrument.ticker), ["NVDA"]);
    for (const row of rows) {
      const state = toRankRow("en", row, undefined, row.instrument.ticker === "NVDA").state;
      expect(html).toMatch(new RegExp(`<a href="/en/company/${row.instrument.ticker}"[^>]*data-state="${state}"`));
    }
  });

  it("reads no scores, market caps or revenue for a viewer without the stock area", async () => {
    vi.stubEnv("MARKETS_VIEWS", "on");
    vi.stubEnv("DATA_MODE", "db");
    const saved = who.viewer;
    who.viewer = { tier: "free", preview: false, userId: "3", plan: "passive" };
    try {
      await expect(Heatmap(props("en"))).rejects.toThrow(/404|NOT_FOUND/);
      expect(scores).not.toHaveBeenCalled();
      expect(caps).not.toHaveBeenCalled();
      expect(revenues).not.toHaveBeenCalled();
    } finally { who.viewer = saved; }
  });

  it("uses the heavy loss tone on a sector tile and its dot", async () => {
    const [row] = await scoredUniverse();
    const bars = row.result.inputs.bars.map((bar, index, all) => ({ ...bar, close: index === all.length - 22 ? 100 : index === all.length - 1 ? 63 : bar.close }));
    scores.mockResolvedValue({ rows: [{ ...row, result: { ...row.result, inputs: { ...row.result.inputs, bars } } }], sample: true, lastUpdated: row.result.asOf, stale: false });
    const html = renderToStaticMarkup(await Heatmap(props("en")));
    const tone = priceTone("1m", -37);
    expect(html).toMatch(new RegExp(`class="[^"]*${tone}[^"]*" title="[^"]*" href="/en/company/${row.instrument.ticker}"`));
    expect(html.match(new RegExp(tone, "g"))?.length).toBeGreaterThanOrEqual(2);
  });

  it.each(["en", "sk"])("shows an empty state in %s", async (locale) => {
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: null, stale: false });
    expect(renderToStaticMarkup(await Heatmap(props(locale)))).toContain(getHeatmapMessages(locale as "en").empty);
  });

  it("uses canonical heat map metadata", async () => {
    const meta = await page.generateMetadata(props("sk"));
    expect(meta.alternates?.canonical).toBe("/sk/heatmap");
  });
});

describe("heat map wording", () => {
  const banned = /\bbuy\b|\bsell\b|recommend|hot stocks?|opportunit|\bbest\b|top picks?|\bkúp\w*|\bpredaj\w*|\bpredať|odporúč(?!anie)\w*|príležitos\w*|najlepš\w*|horúc\w*/i;
  it.each(["en", "sk"] as const)("has no advice wording in %s", (locale) => {
    for (const text of leaves(getHeatmapMessages(locale))) expect(text).not.toMatch(banned);
  });
  it("has the same keys and placeholders in EN and SK", () => {
    const keys = (value: unknown, path = ""): string[] => typeof value === "string" ? [path] : Object.entries(value as object).flatMap(([k, v]) => keys(v, path ? `${path}.${k}` : k));
    expect(keys(getHeatmapMessages("sk")).sort()).toEqual(keys(getHeatmapMessages("en")).sort());
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join();
    const en = leaves(getHeatmapMessages("en")), sk = leaves(getHeatmapMessages("sk"));
    en.forEach((text, i) => expect(ph(sk[i])).toBe(ph(text)));
  });
});
