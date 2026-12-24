import { describe, expect, it, vi } from "vitest";
import { hiddenRowsCss } from "./filter-css";
import { createWatchlistStore, parseWatchlist, watchlistKey, watchlistLimit } from "./store";

function browser(initial?: string) {
  const items = new Map<string, string>(initial === undefined ? [] : [[watchlistKey, initial]]);
  const tabs = new Set<(event: StorageEvent) => void>();
  const setItem = vi.fn((key: string, value: string) => void items.set(key, value));
  const host = {
    localStorage: { getItem: (key: string) => items.get(key) ?? null, setItem },
    addEventListener: (_: string, listener: unknown) => void tabs.add(listener as (event: StorageEvent) => void),
    removeEventListener: (_: string, listener: unknown) => void tabs.delete(listener as (event: StorageEvent) => void),
  };
  const fire = (key: string | null) => tabs.forEach((listener) => listener({ key } as StorageEvent));
  return { host: () => host as never, items, tabs, setItem, fire };
}
const many = (count: number) => Array.from({ length: count }, (_, i) => `T${i}`);

describe("parseWatchlist", () => {
  it("returns an empty list for missing, corrupt or wrongly shaped data", () => {
    for (const raw of [null, "", "{", "null", "7", '"NVDA"', '{"a":1}']) expect(parseWatchlist(raw)).toEqual([]);
  });
  it("keeps valid tickers once, in order and within the limit", () => {
    expect(parseWatchlist('["nvda","NVDA",5,null,"BRK.B","<b>","","A B"]')).toEqual(["NVDA", "BRK.B"]);
    expect(parseWatchlist(JSON.stringify(many(watchlistLimit + 20)))).toHaveLength(watchlistLimit);
  });
});

describe("watchlist store", () => {
  it("adds and removes a ticker, saves it and notifies subscribers", () => {
    const tab = browser();
    const store = createWatchlistStore(tab.host);
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.toggle("nvda")).toBe("added");
    expect(store.snapshot()).toEqual(["NVDA"]);
    expect(tab.items.get(watchlistKey)).toBe('["NVDA"]');
    expect(store.toggle("NVDA")).toBe("removed");
    expect(store.snapshot()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);
  });
  it("recovers from corrupt JSON on the next change", () => {
    const tab = browser("{broken");
    const store = createWatchlistStore(tab.host);
    expect(store.snapshot()).toEqual([]);
    expect(store.toggle("AMD")).toBe("added");
    expect(tab.items.get(watchlistKey)).toBe('["AMD"]');
  });
  it("keeps the snapshot reference stable between changes", () => {
    const store = createWatchlistStore(browser('["AMD"]').host);
    const first = store.snapshot();
    store.subscribe(() => undefined);
    expect(store.snapshot()).toBe(first);
  });
  it("refuses tickers over the limit and invalid tickers without writing", () => {
    const tab = browser(JSON.stringify(many(watchlistLimit)));
    const store = createWatchlistStore(tab.host);
    expect(store.toggle("NVDA")).toBe("full");
    expect(store.toggle("<script>")).toBe("invalid");
    expect(tab.setItem).not.toHaveBeenCalled();
    expect(store.toggle("T0")).toBe("removed");
    expect(store.toggle("NVDA")).toBe("added");
  });
  it("follows changes and a full clear made in another tab", () => {
    const tab = browser('["AMD"]');
    const store = createWatchlistStore(tab.host);
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    tab.items.set(watchlistKey, '["AMD","NVDA"]');
    tab.fire("unrelated");
    expect(listener).not.toHaveBeenCalled();
    tab.fire(watchlistKey);
    expect(store.snapshot()).toEqual(["AMD", "NVDA"]);
    tab.items.clear();
    tab.fire(null);
    expect(store.snapshot()).toEqual([]);
    stop();
    expect(tab.tabs.size).toBe(0);
  });
  it("does not overwrite a ticker another tab saved first", () => {
    const tab = browser();
    const store = createWatchlistStore(tab.host);
    store.snapshot();
    tab.items.set(watchlistKey, '["AMD"]');
    store.toggle("NVDA");
    expect(tab.items.get(watchlistKey)).toBe('["AMD","NVDA"]');
  });
  it("works for the page view when storage is blocked", () => {
    const tab = browser();
    tab.setItem.mockImplementation(() => { throw new Error("blocked"); });
    const store = createWatchlistStore(tab.host);
    expect(store.toggle("AMD")).toBe("added");
    expect(store.toggle("NVDA")).toBe("added");
    expect(store.snapshot()).toEqual(["AMD", "NVDA"]);
  });
});

describe("hiddenRowsCss", () => {
  it("hides every row outside the watchlist", () => {
    expect(hiddenRowsCss("stock-list", ["NVDA", "BRK.B"])).toBe('#stock-list [data-ticker]:not([data-ticker="NVDA"],[data-ticker="BRK.B"]){display:none!important}');
    expect(hiddenRowsCss("stock-list", [])).toBe("#stock-list [data-ticker]{display:none!important}");
  });
  it("never writes unchecked text into the style sheet", () => {
    expect(hiddenRowsCss("x{}*", ["NVDA"])).toBe("");
    expect(hiddenRowsCss("list", ['"]){}*{color:red'])).toBe("#list [data-ticker]{display:none!important}");
  });
});
