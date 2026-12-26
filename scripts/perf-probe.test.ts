import { describe, expect, it, vi } from "vitest";
import { BUDGET, PATHS, percentile, probe, summarize, urlList, violations } from "./perf-probe.mjs";

describe("target guard", () => {
  it("rejects production", async () => {
    vi.stubEnv("ALLOW_PROD", "0");
    await expect(probe("https://invest.filipcsupka.online", 1)).rejects.toThrow("Refusing production");
    await expect(probe("https://INVEST.FILIPCSUPKA.ONLINE.:443", 1)).rejects.toThrow("Refusing production");
    vi.unstubAllEnvs();
  });
  it("rejects targets that can hide another destination", async () => {
    await expect(probe("http://localhost:3000@invest.filipcsupka.online", 1)).rejects.toThrow();
    await expect(probe("http://localhost:3000/redirect", 1)).rejects.toThrow();
  });
});

describe("percentile", () => {
  it("uses nearest rank on unsorted input", () => {
    const v = [50, 10, 40, 20, 30];
    expect(percentile(v, 50)).toBe(30);
    expect(percentile(v, 95)).toBe(50);
    expect(percentile(v, 0)).toBe(10);
    expect(percentile(v, 100)).toBe(50);
  });
  it("handles one value and empty input", () => {
    expect(percentile([7], 95)).toBe(7);
    expect(percentile([], 50)).toBeNull();
  });
  it("does not change the input", () => {
    const v = [3, 1, 2];
    percentile(v, 50);
    expect(v).toEqual([3, 1, 2]);
  });
});

describe("summarize", () => {
  it("counts statuses and leaves failed requests out of timings", () => {
    const s = summarize([
      { status: 200, ttfbMs: 100, totalMs: 150, htmlBytes: 10 },
      { status: 200, ttfbMs: 300, totalMs: 350, htmlBytes: 30 },
      { status: 503, ttfbMs: 20, totalMs: 25, htmlBytes: 5 },
      { status: 0, ttfbMs: 0, totalMs: 3000, htmlBytes: 0 },
    ]);
    expect(s.n).toBe(4);
    expect(s.status).toEqual({ 200: 2, 503: 1, 0: 1 });
    expect(s.ttfbP50).toBe(100);
    expect(s.htmlBytesP95).toBe(30);
  });
});

describe("urlList", () => {
  it("covers both locales and trims the base", () => {
    const u = urlList("https://example.test/");
    expect(u).toHaveLength(24);
    expect(u).toContain("https://example.test/en");
    expect(u).toContain("https://example.test/sk/company/AMD");
    expect(u).toContain("https://example.test/en/stocks");
    expect(u).toContain("https://example.test/sk/etf/fund/SPY");
    expect(u).toContain("https://example.test/en/owner/data");
    expect(u).toContain("https://example.test/sk/owner/horizons");
  });
});

describe("probe", () => {
  it("sets a route JS ceiling for every fixture path and uses the scalar for other paths", () => {
    expect(PATHS.map((path) => path || "/").filter((path) => !(path in BUDGET.jsBytesByRoute))).toEqual([]);
    const entry = { cold: { status: 200, ttfbMs: 1, totalMs: 1, htmlBytes: 1 }, warm: { n: 1, status: { 200: 1 }, ttfbP50: 1, ttfbP95: 1, totalP50: 1, totalP95: 1, htmlBytesP95: 1 }, flightStatus: 200, flightBytes: 1, jsStatus: 200, jsBytes: BUDGET.jsBytesByRoute["/"] + 1, jsFiles: 1 };
    expect(violations({ "/en": entry }, true)).toEqual([`/en: JS ${entry.jsBytes} bytes > ${BUDGET.jsBytesByRoute["/"]} bytes`]);
    expect(violations({ "/sk": entry }, true)).toEqual([`/sk: JS ${entry.jsBytes} bytes > ${BUDGET.jsBytesByRoute["/"]} bytes`]);
    expect(violations({ "/en/unlisted": entry }, true)).toEqual([]);
  });

  it("reports the first request apart from the warm ones", async () => {
    const { probe } = await import("./perf-probe.mjs");
    const fetchMock = vi.fn(async (url: string, options?: { headers?: Record<string, string> }) => {
      if (String(url).includes("/_next/static/")) return new Response("javascript");
      if (options?.headers?.rsc) return new Response("flight");
      if (url.includes("/owner/")) return new Response("denied", { status: 401 });
      if (url.includes("/etf/")) return new Response("not found", { status: 404 });
      return new Response('<script src="/_next/static/chunks/shared.js"></script>', { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const out = await probe("https://example.test", 3);
    vi.unstubAllGlobals();
    const entry = out["/en"];
    expect(entry.cold?.status).toBe(200);
    expect(entry.warm.n).toBe(2);
    expect(entry.flightBytes).toBe(6);
    expect(entry.flightStatus).toBe(200);
    expect(entry.jsBytes).toBe(10);
    expect(entry.jsStatus).toBe(200);
    expect(entry.jsFiles).toBe(1);
    expect(out["/en/owner/data"].cold.status).toBe(401);
    expect(out["/en/etf"].cold.status).toBe(200);
    expect(out["/en/etf/track-record"].cold.status).toBe(404);
    expect(violations(out)).toEqual([]);
  });

  it("reports a gated page that streams its 404 inside an HTTP 200 response", async () => {
    const { probe } = await import("./perf-probe.mjs");
    vi.stubGlobal("fetch", vi.fn(async (url: string, options?: { headers?: Record<string, string> }) => {
      if (String(url).includes("/_next/static/")) return new Response("javascript");
      if (options?.headers?.rsc) return new Response("flight");
      if (url.includes("/owner/")) return new Response("denied", { status: 401 });
      if (url.includes("/etf/track-record")) return new Response("NEXT_HTTP_ERROR_FALLBACK;404", { status: 200 });
      if (url.includes("/etf/")) return new Response("not found", { status: 404 });
      return new Response("page", { status: 200 });
    }));
    const out = await probe("https://example.test", 2);
    vi.unstubAllGlobals();
    expect(out["/en/etf/track-record"].cold.status).toBe(200);
    expect(violations(out)).toEqual(["/en/etf/track-record: unexpected status 200,200", "/sk/etf/track-record: unexpected status 200,200"]);
  });

  it("fails a size ceiling and an owner gate status", () => {
    const entry = { cold: { status: 200, ttfbMs: 1, totalMs: 1, htmlBytes: BUDGET.htmlBytes + 1 }, warm: { n: 1, status: { 200: 1 }, ttfbP50: 1, ttfbP95: 1, totalP50: 1, totalP95: 1, htmlBytesP95: 1 }, flightStatus: 200, flightBytes: BUDGET.flightBytes + 1, jsStatus: 200, jsBytes: BUDGET.jsBytes + 1, jsFiles: 1 };
    expect(violations({ "/en/owner/data": entry })).toHaveLength(4);
  });

  it("expects the ETF ratings page open, a fund page open or missing and the ETF track record owner-only", () => {
    const entry = { cold: { status: 200, ttfbMs: 1, totalMs: 1, htmlBytes: 1 }, warm: { n: 1, status: { 200: 1 }, ttfbP50: 1, ttfbP95: 1, totalP50: 1, totalP95: 1, htmlBytesP95: 1 }, flightStatus: 200, flightBytes: 1, jsStatus: 200, jsBytes: 1, jsFiles: 1 };
    const missing = { ...entry, cold: { ...entry.cold, status: 404 }, warm: { ...entry.warm, status: { 404: 1 } }, flightStatus: 404 };
    expect(violations({ "/en/etf": entry, "/en/etf/fund/SPY": entry, "/sk/etf/fund/SPY": missing, "/en/etf/track-record": missing }, true)).toEqual([]);
    expect(violations({ "/en/etf": missing }, true)).toEqual(["/en/etf: unexpected status 404,404", "/en/etf: Flight status 404"]);
    expect(violations({ "/en/etf/track-record": entry }, true)).toEqual(["/en/etf/track-record: unexpected status 200,200"]);
  });

  it("fails the documented warm TTFB budget", () => {
    const entry = { cold: { status: 200, ttfbMs: 1, totalMs: 1, htmlBytes: 1 }, warm: { n: 1, status: { 200: 1 }, ttfbP50: BUDGET.standardP50Ms + 1, ttfbP95: BUDGET.standardP95Ms + 1, totalP50: 1, totalP95: 1, htmlBytesP95: 1 }, flightStatus: 200, flightBytes: 1, jsStatus: 200, jsBytes: 1, jsFiles: 1 };
    expect(violations({ "/en/company/NVDA": entry })).toHaveLength(2);
    expect(violations({ "/en/company/NVDA": entry }, true)).toEqual([]);
    for (const route of ["/stocks", "/company/NVDA", "/track-record"]) {
      expect(violations({ [`/en${route}`]: { ...entry, cold: { ...entry.cold, status: 404 } } }, true)).toEqual([`/en${route}: unexpected status 404,200`]);
    }
  });

  it("reports failed Flight and JS fetches without stopping the report", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, options?: { headers?: Record<string, string> }) => {
      if (options?.headers?.rsc && String(url).endsWith("/dashboard")) return new Response("error", { status: 503 });
      if (options?.headers?.rsc) throw new Error("Flight unavailable");
      if (String(url).includes("/_next/static/")) return new Response("missing", { status: 404 });
      return new Response('<script src="/_next/static/chunks/shared.js"></script>');
    }));
    const out = await probe("https://example.test", 1);
    vi.unstubAllGlobals();
    expect(out["/en"].flightStatus).toBe(0);
    expect(out["/en"].jsStatus).toBe(0);
    expect(violations({ "/en": out["/en"] }, true)).toEqual(["/en: Flight status 0", "/en: JS asset status 0"]);
    expect(out["/en/dashboard"].flightStatus).toBe(503);
    expect(violations({ "/en/dashboard": out["/en/dashboard"] }, true)).toContain("/en/dashboard: Flight status 503");
  });
});
