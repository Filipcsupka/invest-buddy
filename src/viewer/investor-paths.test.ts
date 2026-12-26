import { expect, it } from "vitest";
import { canOpenFunds, canSeeStockData, canUseFundData, canUseVendorData, investorPath, type Viewer } from "./viewer";
import { marketSection, marketsViewable } from "@/markets/gate";
import { pathCards } from "@/config/investor-paths";

const viewers: Record<string, Viewer> = {
  anon: { tier: "free", preview: false },
  free: { tier: "free", preview: false, userId: "6", plan: "free" },
  plus: { tier: "paid", preview: false, userId: "3", plan: "plus" },
  trial: { tier: "paid", preview: false, userId: "4", plan: "trial" },
  owner: { tier: "admin", preview: false, owner: true, userId: "1" },
};
const prod = { DATA_MODE: "db", EODHD_PRIVATE_USE: "on", MARKETS_VIEWS: "on" };

it.each(["on", "off"] as const)("private use %s: stored stock scores stay Active-only with and without a licence", (privateUse) => {
  for (const licence of ["on", "off"]) {
    const env = { EODHD_PRIVATE_USE: privateUse, VENDOR_DISPLAY_LICENSE: licence, DATA_MODE: "db" };
    for (const name of ["anon", "free"]) expect(canSeeStockData(viewers[name]!, env), `${name} ${licence}`).toBe(false);
    for (const name of ["plus", "trial", "owner"]) expect(canSeeStockData(viewers[name]!, env), `${name} ${licence}`).toBe(true);
    expect(canUseVendorData(viewers.anon!, env), `anon vendor ${licence}`).toBe(false);
  }
});

it("opens only the fixture sample universe to everyone, and only while private use is off", () => {
  for (const licence of ["on", "off"])
    for (const name of ["anon", "free"]) {
      expect(canSeeStockData(viewers[name]!, { EODHD_PRIVATE_USE: "off", VENDOR_DISPLAY_LICENSE: licence, DATA_MODE: "fixture" }), name).toBe(true);
      expect(canSeeStockData(viewers[name]!, { EODHD_PRIVATE_USE: "on", VENDOR_DISPLAY_LICENSE: licence, DATA_MODE: "fixture" }), name).toBe(false);
    }
});

// [viewer, stock data, fund data, ETF screen, stock market sections, fund market sections] while EODHD_PRIVATE_USE is on.
it.each([
  ["anon", false, true, true, false, true],
  ["free", false, true, true, false, true],
  ["plus", true, true, true, true, true],
  ["trial", true, true, true, true, true],
  ["owner", true, true, true, true, true],
] as const)("private use: %s stocks=%s funds=%s etf=%s stock markets=%s fund markets=%s", (name, stocks, funds, etf, stockMarkets, fundMarkets) => {
  const viewer = viewers[name]!;
  expect(canSeeStockData(viewer, prod)).toBe(stocks);
  expect(canUseFundData(viewer)).toBe(funds);
  expect(canOpenFunds(viewer)).toBe(etf);
  for (const section of ["screener", "news", "congress", "insiders", undefined]) expect(marketsViewable(viewer, prod, marketSection(section)), String(section)).toBe(stockMarkets);
  for (const section of ["indices", "economy", "calendar", "etf"] as const) expect(marketsViewable(viewer, prod, section), section).toBe(fundMarkets);
});

it("gives the owner's free preview access to ETF and free market data", () => {
  const preview: Viewer = { tier: "free", preview: true, owner: true, userId: null };
  expect(canSeeStockData(preview, prod)).toBe(false);
  expect(canUseFundData(preview)).toBe(true);
  expect(canOpenFunds(preview)).toBe(true);
  for (const section of ["indices", "economy", "calendar", "etf"] as const) {
    expect(marketsViewable(preview, prod, section), section).toBe(true);
  }
  expect(marketsViewable(preview, prod, "stocks")).toBe(false);
});

it("requires a session to open stock data on Plus", () => {
  const viewer: Viewer = { tier: "paid", preview: false, plan: "plus" };
  expect(canSeeStockData(viewer, prod)).toBe(false);
  expect(marketsViewable(viewer, prod, "stocks")).toBe(false);
});

it("MARKETS_VIEWS off closes every market section, for the owner too", () => {
  expect(marketsViewable(viewers.owner!, { MARKETS_VIEWS: "off" }, "indices")).toBe(false);
  expect(marketsViewable(viewers.anon!, { MARKETS_VIEWS: "off" }, "indices")).toBe(false);
});

it.each([
  ["anon", "overview"], ["free", "overview"], ["plus", "active"], ["trial", "active"], ["owner", null],
] as const)("%s is on the %s path", (name, path) => {
  expect(investorPath(viewers[name]!)).toBe(path);
});

it("pathCards marks the own path, open paths and locked paths", () => {
  expect(pathCards({ path: "overview", signedIn: true, access: { active: false, overview: true }, overviewHref: "/indices" })).toEqual([
    { id: "active", state: "locked", href: "/pricing#plus", included: false },
    { id: "overview", state: "current", href: "/indices", included: true },
  ]);
  expect(pathCards({ path: "overview", signedIn: false, access: { active: false, overview: true }, overviewHref: "/methodology" }).map((card) => card.state)).toEqual(["locked", "open"]);
});
