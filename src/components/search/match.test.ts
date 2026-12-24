import { describe, expect, it } from "vitest";
import { scoreMatch, searchEntries, tickerResultLimit, type SearchTicker } from "./match";

const entry = (ticker: string, name: string): SearchTicker => ({ ticker, name, href: `/en/company/${ticker}` });
const tickers = [entry("NVDA", "NVIDIA Corporation"), entry("NOW", "ServiceNow, Inc."), entry("NET", "Cloudflare, Inc."), entry("MSFT", "Microsoft Corporation"), entry("BRK.B", "Berkshire Hathaway Inc."), entry("A", "Agilent Technologies"), entry("AMD", "Advanced Micro Devices"), entry("NVO", "Novo Nordisk")];
const pages = [{ name: "Methodology", href: "/en/methodology" }, { name: "Track record", href: "/en/track-record" }];
const symbols = (query: string) => searchEntries(query, tickers, pages).find((group) => group.kind === "tickers")?.items.map((item) => item.ticker) ?? [];

describe("scoreMatch", () => {
  it("ranks exact ticker, ticker prefix, name start, name word, substring, then loose letters", () => {
    const scores = [
      scoreMatch("now", entry("NOW", "ServiceNow")),
      scoreMatch("nv", entry("NVDA", "NVIDIA Corporation")),
      scoreMatch("micro", entry("MSFT", "Microsoft Corporation")),
      scoreMatch("devices", entry("AMD", "Advanced Micro Devices")),
      scoreMatch("soft", entry("MSFT", "Microsoft Corporation")),
      scoreMatch("mcrsft", entry("MSFT", "Microsoft Corporation")),
    ];
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(new Set(scores).size).toBe(scores.length);
    expect(scores.at(-1)).toBeGreaterThan(0);
  });
  it("ignores case, accents, punctuation and word order", () => {
    expect(scoreMatch("CLOUDFLARE inc", tickers[2])).toBeGreaterThan(0);
    expect(scoreMatch("metodika", { name: "Metodika" })).toBe(900);
    expect(scoreMatch("zoznam sledovanych", { name: "Zoznam sledovaných" })).toBe(900);
    expect(scoreMatch("brkb", tickers[4])).toBe(1000);
    expect(scoreMatch("BRK.B", tickers[4])).toBe(1000);
    expect(scoreMatch("corporation nvidia", tickers[0])).toBeGreaterThan(0);
  });
  it("rejects blanks, unrelated text and letters spread across a long name", () => {
    expect(scoreMatch("  ", tickers[0])).toBe(0);
    expect(scoreMatch("...", tickers[0])).toBe(0);
    expect(scoreMatch("xyz", tickers[0])).toBe(0);
    expect(scoreMatch("bi", entry("ZZZ", "Berkshire Hathaway Inc."))).toBe(0);
  });
});

describe("searchEntries", () => {
  it("puts the exact ticker first and shorter prefixes before longer ones", () => {
    expect(symbols("a")[0]).toBe("A");
    expect(symbols("nv").slice(0, 2)).toEqual(["NVO", "NVDA"]);
    expect(symbols("now")[0]).toBe("NOW");
  });
  it("orders groups by their best hit", () => {
    expect(searchEntries("method", tickers, pages).map((group) => group.kind)).toEqual(["pages"]);
    const both = searchEntries("track", [...tickers, entry("ZZZ", "Fast Track Holdings")], pages);
    expect(both.map((group) => group.kind)).toEqual(["pages", "tickers"]);
  });
  it("lists only pages for a blank query and limits ticker results", () => {
    expect(searchEntries(" ", tickers, pages)).toEqual([{ kind: "pages", items: pages.map((page) => ({ ...page, score: 0 })) }]);
    const many = Array.from({ length: 50 }, (_, i) => entry(`AB${i}`, `Company ${i}`));
    expect(searchEntries("ab", many, [])[0].items).toHaveLength(tickerResultLimit);
    expect(searchEntries("nothing here", tickers, pages)).toEqual([]);
  });
});
