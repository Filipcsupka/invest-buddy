import { describe, expect, it } from "vitest";
import { assetClass, classSummaries, costReturnByClass, flexCategories } from "./asset-class";

describe("asset class from Flex", () => {
  it("reads an ETF only from the Flex sub category, never from the symbol", () => {
    expect(assetClass({ assetCategory: "STK", subCategory: "ETF" })).toBe("etf");
    expect(assetClass({ assetCategory: "STK", subCategory: "COMMON" })).toBe("stocks");
    expect(assetClass({})).toBe("stocks");
    const categories = flexCategories([{ symbol: "CSPX", assetCategory: "STK" }, { symbol: " vwce ", assetCategory: "stk", subCategory: "etf" }, { symbol: "NONE" }]);
    expect(assetClass(categories.get("CSPX") ?? {})).toBe("stocks");
    expect(categories.get("VWCE")).toEqual({ assetCategory: "STK", subCategory: "ETF" });
    expect(categories.has("NONE")).toBe(false);
  });

  it("merges duplicate position rows into the most complete classification", () => {
    const categories = flexCategories([{ symbol: "VWCE", assetCategory: "STK" }, { symbol: "VWCE" }, { symbol: "VWCE", assetCategory: "STK", subCategory: "ETF" }]);
    expect(categories.get("VWCE")).toEqual({ assetCategory: "STK", subCategory: "ETF" });
    expect(assetClass(categories.get("VWCE")!)).toBe("etf");
  });

  it("computes the return against cost per class and leaves a class without cost out", () => {
    const categories = flexCategories([{ symbol: "FUND", assetCategory: "STK", subCategory: "ETF" }]);
    expect(costReturnByClass([{ symbol: "A", valueEur: 110, costEur: 100 }, { symbol: "B", valueEur: 45, costEur: 50 }, { symbol: "FUND", valueEur: 80, costEur: 0 }], categories)).toEqual({ stocks: 3.33 });
  });

  it("summarizes share, count and return per class with an empty ETF class", () => {
    expect(classSummaries({ weights: [{ weightPercent: 60 }, { weightPercent: 40, assetCategory: "STK", subCategory: "COMMON" }, { weightPercent: 0 }], costReturnPercent: { stocks: 12.5 } })).toEqual([
      { assetClass: "stocks", sharePercent: 100, count: 2, costReturnPercent: 12.5 },
      { assetClass: "etf", sharePercent: 0, count: 0, costReturnPercent: null },
    ]);
    expect(classSummaries({ weights: [{ weightPercent: 70 }, { weightPercent: 30, subCategory: "ETF" }] })[1]).toEqual({ assetClass: "etf", sharePercent: 30, count: 1, costReturnPercent: null });
  });
});
