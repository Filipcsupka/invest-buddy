import { afterEach, expect, it, vi } from "vitest";
import type { Viewer } from "@/viewer/viewer";

const who = vi.hoisted(() => ({ viewer: null as Viewer | null }));
const caps = vi.fn(async (tickers: readonly string[]) => new Map(tickers.map((ticker) => [ticker, 1e9])));
vi.mock("@/db/market-cap", () => ({ latestMarketCaps: (tickers: readonly string[]) => caps(tickers) }));
vi.mock("@/viewer/get-viewer", () => ({ getViewer: async () => { if (!who.viewer) throw new Error("no request"); return who.viewer; } }));
const { marketCapViewable, ownerMarketCaps } = await import("./market-cap-access");

const owner: Viewer = { tier: "admin", preview: false, owner: true, userId: "1" };
const others: [string, Viewer][] = [
  ["Plus", { tier: "paid", preview: false, userId: "2", plan: "plus" }],
  ["trial", { tier: "paid", preview: false, userId: "3", plan: "trial" }],
  ["Passive", { tier: "free", preview: false, userId: "4", plan: "passive" }],
  ["free", { tier: "free", preview: false, userId: "5", plan: "free" }],
  ["anonymous", { tier: "paid", preview: false }],
  ["owner preview", { ...owner, tier: "free", preview: true }],
];
const env = { MARKETS_VIEWS: "on" };

afterEach(() => { vi.unstubAllEnvs(); caps.mockClear(); who.viewer = null; });

it("opens market caps to the owner only while market views are on", () => {
  expect(marketCapViewable(owner, env)).toBe(true);
  expect(marketCapViewable(owner, { MARKETS_VIEWS: "off" })).toBe(false);
  expect(marketCapViewable(owner, { ...env, EODHD_PRIVATE_USE: "on" })).toBe(true);
});

it.each(others)("keeps market caps from a %s viewer whatever the licence flags say", (_name, viewer) => {
  for (const flags of [env, { ...env, EODHD_PRIVATE_USE: "on" }, { ...env, VENDOR_DISPLAY_LICENSE: "on" }]) expect(marketCapViewable(viewer, flags)).toBe(false);
});

it("reads stored caps for the owner and nothing for anyone else", async () => {
  vi.stubEnv("MARKETS_VIEWS", "on");
  who.viewer = owner;
  expect(await ownerMarketCaps(["NVDA"])).toEqual(new Map([["NVDA", 1e9]]));
  expect(caps).toHaveBeenCalledExactlyOnceWith(["NVDA"]);
  caps.mockClear();
  for (const [, viewer] of others) {
    who.viewer = viewer;
    expect(await ownerMarketCaps(["NVDA"])).toEqual(new Map());
  }
  who.viewer = null;
  expect(await ownerMarketCaps(["NVDA"])).toEqual(new Map());
  expect(caps).not.toHaveBeenCalled();
});
