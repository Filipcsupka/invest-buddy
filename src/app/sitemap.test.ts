import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reads = vi.hoisted(() => ({ universe: 0, scores: 0 }));
vi.mock("@/data/store", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/data/store")>();
  return { ...real, instrumentUniverse: () => { reads.universe += 1; return real.instrumentUniverse(); }, latestScores: () => { reads.scores += 1; return real.latestScores(); } };
});
import sitemap from "./sitemap";
import { instruments } from "@/data/fixtures";

describe("sitemap", () => {
  const original = { advice: process.env.ADVICE_OUTPUT, mode: process.env.DATA_MODE, privateUse: process.env.EODHD_PRIVATE_USE, markets: process.env.MARKETS_VIEWS };
  beforeEach(() => { process.env.DATA_MODE = "fixture"; process.env.EODHD_PRIVATE_USE = "off"; reads.universe = 0; reads.scores = 0; });
  afterEach(() => {
    if (original.advice === undefined) delete process.env.ADVICE_OUTPUT; else process.env.ADVICE_OUTPUT = original.advice;
    if (original.mode === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = original.mode;
    if (original.privateUse === undefined) delete process.env.EODHD_PRIVATE_USE; else process.env.EODHD_PRIVATE_USE = original.privateUse;
    if (original.markets === undefined) delete process.env.MARKETS_VIEWS; else process.env.MARKETS_VIEWS = original.markets;
  });
  it.each([["db", "off"], ["db", "on"], ["fixture", "on"], [undefined, "off"]])("reads no universe or score and lists no stock page while the stock gate is on (DATA_MODE %s, private use %s)", async (mode, privateUse) => {
    if (mode === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = mode;
    process.env.EODHD_PRIVATE_USE = privateUse;
    const entries = await sitemap();
    expect(reads).toEqual({ universe: 0, scores: 0 });
    expect(entries.map((entry) => entry.url).filter((url) => /\/(?:dashboard|stocks|heatmap|track-record|insiders|company|etf)(?:\/|$)/.test(url))).toEqual([]);
    expect(entries.every((entry) => entry.lastModified === undefined)).toBe(true);
  });
  it("lists the insiders page only while it is an open stock page", async () => {
    process.env.MARKETS_VIEWS = "off";
    expect((await sitemap()).some((entry) => entry.url.endsWith("/en/insiders"))).toBe(true);
    process.env.MARKETS_VIEWS = "on";
    expect((await sitemap()).some((entry) => entry.url.endsWith("/insiders"))).toBe(false);
  });
  it("lists only static public pages in private mode", async () => {
    process.env.EODHD_PRIVATE_USE = "on";
    const entries = await sitemap();
    const urls = entries.map((entry) => entry.url);
    expect(urls).toContainEqual(expect.stringMatching(/\/en\/methodology$/));
    expect(urls.some((url) => /\/(?:dashboard|company|etf|scanner|portfolio)(?:\/|$)/.test(url))).toBe(false);
    expect(entries.every((entry) => entry.lastModified === undefined)).toBe(true);
  });
  it("lists the dashboard, stocks and heat map in both locales", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    for (const path of ["dashboard", "stocks", "heatmap"]) {
      expect(urls.some((url) => url.endsWith(`/en/${path}`)), path).toBe(true);
      expect(urls.some((url) => url.endsWith(`/sk/${path}`)), path).toBe(true);
    }
    expect(urls.some((url) => url.endsWith("/portfolio"))).toBe(false);
  });
  it("lists no filtered, preview or query URL", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls.filter((url) => url.includes("?") || url.includes("view="))).toEqual([]);
  });
  it.each(["on", "off"])("omits sizing with ADVICE_OUTPUT %s, in public and private mode", async (advice) => {
    process.env.ADVICE_OUTPUT = advice;
    for (const privateUse of ["off", "on"]) {
      process.env.EODHD_PRIVATE_USE = privateUse;
      expect((await sitemap()).some((entry) => entry.url.endsWith("/sizing")), privateUse).toBe(false);
    }
  });
  it("lists one company page per instrument and locale", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    for (const { ticker } of instruments) {
      expect(urls.filter((url) => url.endsWith(`/en/company/${ticker}`))).toHaveLength(1);
      expect(urls.filter((url) => url.endsWith(`/sk/company/${ticker}`))).toHaveLength(1);
    }
    expect(urls.filter((url) => url.includes("/company/"))).toHaveLength(instruments.length * 2);
  });
  it("dates every entry from the data and links both languages", async () => {
    for (const entry of await sitemap()) {
      expect(entry.lastModified).toMatch(/^\d{4}-\d{2}-\d{2}/);
      const languages = entry.alternates?.languages as Record<string, string>;
      expect(Object.keys(languages).sort()).toEqual(["en-GB", "sk-SK", "x-default"]);
      expect(languages["x-default"]).toBe(languages["en-GB"]);
    }
  });
});
