import { describe, expect, it } from "vitest";
import { marketSection, marketsViewable } from "@/markets/gate";
import { areaAccess, areaOfPath, marketArea, type AreaAccess } from "./area-access";
import { canOpenFunds, canSeeStockData, isOwner, type Viewer } from "./viewer";

const viewers: [AreaAccess, Viewer][] = [
  ["free", { tier: "free", preview: false, owner: false, userId: "6", plan: "free" }],
  ["passive", { tier: "free", preview: false, owner: false, userId: "5", plan: "passive" }],
  ["plus", { tier: "paid", preview: false, owner: false, userId: "3", plan: "plus" }],
  ["owner", { tier: "admin", preview: false, owner: true, userId: "1" }],
];
const stockAreas = ["dashboard", "stocks", "company", "heatmap", "track-record", "insiders", "ideas", "scanner", "portfolio"];
const marketAreas = ["indices", "economy", "calendar", "news", "congress", "screener"];
const fundAreas = ["etf", "etf/fund/vwce-xetra"];
const ownerAreas = ["etf/track-record", "etf/VWCE", "etf/fund", "sizing", "owner/data", "owner-allocation"];

const pagesOn = { DATA_MODE: "db", ADVICE_OUTPUT: "on", IDEAS_PAGE: "on", OWNER_VIEW: "on" };

const opens = (area: string, viewer: Viewer, env: Record<string, string | undefined>): boolean => {
  if (ownerAreas.includes(area)) return isOwner(viewer) && !viewer.preview;
  if (fundAreas.includes(area)) return canOpenFunds(viewer, env);
  if (marketAreas.includes(area)) return marketsViewable(viewer, env, marketSection(area));
  return canSeeStockData(viewer, env);
};
const lowestPlan = (area: string, env: Record<string, string | undefined>) => viewers.find(([, viewer]) => opens(area, viewer, env))?.[0];

describe("area access label", () => {
  it.each([
    ["private use", { ...pagesOn, MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on" }],
    ["private use with a licence flag", { ...pagesOn, MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on", VENDOR_DISPLAY_LICENSE: "on" }],
    ["display licence", { ...pagesOn, MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "off", VENDOR_DISPLAY_LICENSE: "on" }],
    ["no licence", { ...pagesOn, MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "off" }],
  ])("names the lowest plan the access rules open each area to (%s)", (_name, env) => {
    for (const area of [...stockAreas, ...marketAreas, ...fundAreas, ...ownerAreas]) expect(areaAccess(area, env), area).toBe(lowestPlan(area, env));
  });

  it("never names a plan for owner-only pages and names Passive for ETF ratings", () => {
    const env = { ...pagesOn, MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on" };
    for (const area of ownerAreas) expect(areaAccess(area, env), area).toBe("owner");
    for (const area of fundAreas) expect(areaAccess(area, env), area).toBe("passive");
    expect(areaAccess("stocks", env)).toBe("plus");
    expect(areaAccess("indices", { ...env, EODHD_PRIVATE_USE: "off", VENDOR_DISPLAY_LICENSE: "on" })).toBe("free");
    expect(areaAccess("etf", { ...env, EODHD_PRIVATE_USE: "off", VENDOR_DISPLAY_LICENSE: "on" })).toBe("passive");
  });

  it("marks an area that is switched off as closed for every plan, and keeps the ETF pages apart from the market switch", () => {
    const off = { ...pagesOn, MARKETS_VIEWS: "off", EODHD_PRIVATE_USE: "on" };
    for (const area of [...marketAreas, "indices/GSPC", "etf/fund/vwce-xetra/holdings"]) {
      expect(areaAccess(area, off), area).toBe("closed");
      expect(marketArea(area, off), area).toBe(true);
    }
    for (const area of fundAreas) expect(areaAccess(area, off), area).toBe("passive");
    for (const area of ownerAreas) expect(areaAccess(area, off), area).toBe("owner");
    for (const area of ["stocks", "insiders", "ideas"]) expect(areaAccess(area, off), area).toBe("plus");
    for (const [name, areas] of [["ADVICE_OUTPUT", ["sizing", "ideas"]], ["IDEAS_PAGE", ["ideas"]], ["OWNER_VIEW", ["owner/data", "owner-allocation"]], ["INSIDERS_PAGE", ["insiders"]]] as const) {
      for (const area of areas) expect(areaAccess(area, { ...off, [name]: "off" }), `${name} ${area}`).toBe("closed");
    }
  });

  it("reads the area from a page path", () => {
    expect(areaOfPath("/en")).toBe("");
    expect(areaOfPath("/sk/etf/fund/vwce-xetra/holdings/")).toBe("etf/fund/vwce-xetra/holdings");
  });
});
