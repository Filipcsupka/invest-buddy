import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/viewer/viewer";

const universe = vi.fn();
const scores = vi.fn();
const who = vi.hoisted(() => ({ viewer: { tier: "free", preview: false } as Viewer }));
vi.mock("@/viewer/get-viewer", async (importOriginal) => ({ ...await importOriginal<typeof import("@/viewer/get-viewer")>(), getViewer: async () => who.viewer }));
vi.mock("@/data/held-signals", () => ({ currentSignals: async () => [] }));
vi.mock("@/data/store", () => ({ latestPortfolio: async () => null, instrumentForTicker: async (ticker: string) => (await universe()).find((item: { ticker: string }) => item.ticker === ticker.toUpperCase()) ?? null, scoreForTicker: async (ticker: string) => { const data = await scores(); return { ...data, rows: data.rows.find((item: { instrument: { ticker: string } }) => item.instrument.ticker === ticker) ?? null }; } }));

import CompanyLayout from "./layout";

const render = async (ticker: string, locale = "en") => renderToStaticMarkup(await CompanyLayout({ children: <p>body</p>, params: Promise.resolve({ locale, ticker }) }));
const blocks = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1].replace(/&quot;/g, '"')));

beforeEach(() => { vi.stubEnv("DATA_MODE", "fixture"); vi.stubEnv("EODHD_PRIVATE_USE", "off"); });
afterEach(() => { vi.unstubAllEnvs(); universe.mockReset(); scores.mockReset(); who.viewer = { tier: "free", preview: false }; });

describe("company layout JSON-LD", () => {
  it.each([
    ["a visitor", { tier: "free", preview: false }],
    ["a free account", { tier: "free", preview: false, userId: "6", plan: "free" }],
    ["a Passive account", { tier: "free", preview: false, userId: "5", plan: "passive" }],
    ["the owner in free preview", { tier: "free", preview: true, owner: true, userId: "1" }],
  ] as [string, Viewer][])("answers 404 and reads no instrument or score for %s while the stock gate is on", async (_name, viewer) => {
    vi.stubEnv("DATA_MODE", "db");
    who.viewer = viewer;
    universe.mockResolvedValue([{ ticker: "ZZZZ", name: "Zed Corp", sector: "x", tier: null, source: "guide" }]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: "2026-10-09", stale: false });
    await expect(render("ZZZZ")).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
    expect(universe).not.toHaveBeenCalled();
    expect(scores).not.toHaveBeenCalled();
  });
  it("emits the structured data for a viewer of the stock area while the stock gate is on", async () => {
    vi.stubEnv("DATA_MODE", "db");
    who.viewer = { tier: "paid", preview: false, userId: "3", plan: "plus" };
    universe.mockResolvedValue([{ ticker: "ZZZZ", name: "Zed Corp", sector: "x", tier: null, source: "guide" }]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: "2026-10-09", stale: false });
    expect(blocks(await render("ZZZZ")).map((item) => item["@type"])).toEqual(["WebPage", "Dataset", "BreadcrumbList"]);
  });
  it("emits parseable page, dataset and breadcrumb without rating fields", async () => {
    universe.mockResolvedValue([{ ticker: "ZZZZ", name: "Zed Corp", sector: "x", tier: null, source: "guide" }]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: "2026-10-09", stale: false });
    const html = await render("zzzz", "sk");
    const data = blocks(html);
    expect(data.map((item) => item["@type"])).toEqual(["WebPage", "Dataset", "BreadcrumbList"]);
    expect(data[0].dateModified).toBe("2026-10-09");
    expect(html).toContain("body");
    expect(html).not.toMatch(/ratingValue|aggregateRating|reviewRating|offers/);
  });
  it("uses the generated description when a score exists, with no rating fields", async () => {
    universe.mockResolvedValue([{ ticker: "ZZZZ", name: "Zed Corp", sector: "x", tier: null, source: "guide" }]);
    const ids = ["revenue-acceleration", "earnings", "accumulation", "above-ma", "uptrend", "green-volume", "dip", "rotation", "macro-data"];
    const ruleHits = ids.map((id, i) => ({ id, label: id, points: 1, matched: i < 5, detail: "" }));
    scores.mockResolvedValue({ rows: [{ instrument: { ticker: "ZZZZ" }, result: { ticker: "ZZZZ", state: "Watch", asOf: "2026-10-09", ruleHits } }], sample: false, lastUpdated: "2026-10-09", stale: false });
    const html = await render("ZZZZ", "en");
    expect(blocks(html)[0].description).toContain("ZZZZ lacks valid evidence for a current verdict: no current signal.");
    expect(html).not.toMatch(/ratingValue|aggregateRating|reviewRating|offers/);
  });
  it("describes a collect-only name without a signal by its list", async () => {
    universe.mockResolvedValue([{ ticker: "ZZZZ", name: "Zed Corp", sector: "x", tier: null, source: "guide", list: "extended" }]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: "2026-10-09", stale: false });
    expect(blocks(await render("ZZZZ"))[0].description).toContain("No signal yet (collect-only list).");
  });
  it("emits nothing for an unknown ticker or a failed read", async () => {
    universe.mockResolvedValue([]);
    scores.mockResolvedValue({ rows: [], sample: false, lastUpdated: null, stale: false });
    expect(blocks(await render("NOPE"))).toEqual([]);
    universe.mockRejectedValue(new Error("db"));
    expect(blocks(await render("NOPE"))).toEqual([]);
  });
});
