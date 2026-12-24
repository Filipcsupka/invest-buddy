import { readFileSync, readdirSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getSearchMessages } from "@/i18n/search-messages";
import { getWatchlistMessages } from "@/i18n/watchlist-messages";
import { getTreemapMessages } from "@/heatmap/treemap-messages";
vi.mock("next/link", () => ({ default: ({ prefetch, children, href, ...rest }: { prefetch?: boolean | null; children?: React.ReactNode; href: string }) => <a href={href} data-prefetch={String(prefetch)} {...rest}>{children}</a> }));
import { WatchStar } from "./watch-star";
import { SavedTickers, WatchlistFilter } from "./watchlist-filter";

type Tree = { [key: string]: string | Tree };
const leaves = (tree: Tree, prefix = ""): [string, string][] => Object.entries(tree).flatMap(([key, value]) => (typeof value === "string" ? [[prefix + key, value] as [string, string]] : leaves(value, `${prefix}${key}.`)));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe.each(["en", "sk"] as const)("watchlist markup (%s)", (locale) => {
  const labels = getWatchlistMessages(locale);
  it("renders a named toggle that starts unpressed in shared HTML", () => {
    const html = renderToStaticMarkup(<WatchStar ticker="NVDA" labels={labels} />);
    expect(html).toContain(`aria-label="${labels.star.replace("{ticker}", "NVDA")}"`);
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-hidden="true"');
  });
  it("renders the filter chip off, with a status region and no style", () => {
    const html = renderToStaticMarkup(<WatchlistFilter locale={locale} listId="stock-list" tickers={["NVDA"]} labels={labels} />);
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('aria-controls="stock-list"');
    expect(html).toContain('role="status"');
    expect(html).not.toContain("<style");
    expect(html).not.toContain("/company/");
    expect(html).not.toContain(labels.saved);
  });
  it("lists every saved ticker with a company link that is never prefetched", () => {
    const html = renderToStaticMarkup(<SavedTickers locale={locale} tickers={["NVDA", "BRK.B", "AMD"]} label={labels.saved} />);
    expect(html).toContain(`<nav class="_saved_`);
    expect(html).toContain(`aria-label="${labels.saved}"`);
    expect([...html.matchAll(/<a href="([^"]+)" data-prefetch="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((match) => match.slice(1))).toEqual([
      [`/${locale}/company/NVDA`, "false", "NVDA"],
      [`/${locale}/company/BRK.B`, "false", "BRK.B"],
      [`/${locale}/company/AMD`, "false", "AMD"],
    ]);
    expect(renderToStaticMarkup(<SavedTickers locale={locale} tickers={[]} label={labels.saved} />)).toBe("");
  });
});

it.each([["search", getSearchMessages], ["watchlist", getWatchlistMessages], ["treemap", getTreemapMessages]] as const)("keeps %s copy in step between EN and SK", (_, get) => {
  const en = leaves(get("en") as unknown as Tree);
  const sk = new Map(leaves(get("sk") as unknown as Tree));
  expect([...sk.keys()].sort()).toEqual(en.map(([key]) => key).sort());
  for (const [key, value] of en) {
    expect(sk.get(key)?.trim(), key).toBeTruthy();
    expect(placeholders(sk.get(key)!), key).toEqual(placeholders(value));
    if (key !== "columns.ticker") expect(sk.get(key), key).not.toBe(value);
    for (const text of [value, sk.get(key)!]) expect(text, key).not.toMatch(/[–—]|\b(buy|sell|recommend|kúpiť|predať|odporúč)/i);
  }
});

it("sends nothing to the server", () => {
  const folder = "src/components/watchlist";
  for (const file of readdirSync(folder).filter((name) => /\.tsx?$/.test(name) && !name.includes(".test."))) expect(readFileSync(`${folder}/${file}`, "utf8"), file).not.toMatch(/fetch\(|sendBeacon|document\.cookie|XMLHttpRequest|useRouter/);
});
