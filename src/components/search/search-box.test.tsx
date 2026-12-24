import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import type { IdentityState } from "../auth/identity-store";

const state = vi.hoisted(() => ({ current: { status: "server" } as IdentityState, pages: [] as { name: string; href: string }[], tickers: [] as unknown[], onRefresh: undefined as (() => void) | undefined }));
vi.mock("next/navigation", () => ({ usePathname: () => "/en/dashboard", useRouter: () => ({ push: () => undefined }) }));
vi.mock("../auth/identity-store", async (importOriginal) => ({ ...(await importOriginal<typeof import("../auth/identity-store")>()), useIdentity: () => state.current }));
vi.mock("./search-trigger", () => ({
  SearchTrigger: (props: { pages: { name: string; href: string }[]; tickers: unknown[]; placement: string; onRefresh?: () => void }) => {
    Object.assign(state, { pages: props.pages, tickers: props.tickers, onRefresh: props.onRefresh });
    return <button data-placement={props.placement} />;
  },
}));
import { getSearchMessages } from "@/i18n/search-messages";
import { SEARCH_URL, SearchBox, loadTickers, parseTickers, tickersFor, viewerKey } from "./search-box";

afterEach(() => { state.current = { status: "server" }; });
const items = [
  { href: "/dashboard", text: "Dashboard" },
  { href: "/stocks", text: "Stock screen", locked: true },
  { href: "/etf", text: "ETF ratings", locked: true, passive: true },
  { href: "/indices", text: "Indices", locked: true, passive: true, freeOpen: true },
  { href: "/pricing", text: "Pricing" },
] as const;
const hrefs = (me?: Extract<IdentityState, { status: "ready" }>["me"]) => {
  if (me) state.current = { status: "ready", me };
  renderToStaticMarkup(<SearchBox locale="en" items={items} labels={getSearchMessages("en")} placement="side" />);
  return state.pages.map((page) => page.href);
};

it("starts with no ticker and lists pages by what the viewer may open", () => {
  const locked = ["/en/dashboard", "/en/plus-preview?page=stocks", "/en/plus-preview?page=etf", "/en/plus-preview?page=indices", "/en/pricing"];
  expect(hrefs()).toEqual(locked);
  expect(state.tickers).toEqual([]);
  expect(state.pages.map((page) => page.name)).toEqual(items.map((item) => item.text));
  expect(hrefs({ kind: "anon", markets: false })).toEqual(locked);
  expect(hrefs({ kind: "customer", email: "a@b.cz", plan: "free", markets: false })).toEqual(["/en/dashboard", "/en/plus-preview?page=stocks", "/en/plus-preview?page=etf", "/en/indices", "/en/pricing"]);
  expect(hrefs({ kind: "customer", email: "a@b.cz", plan: "passive", markets: false })).toEqual(["/en/dashboard", "/en/plus-preview?page=stocks", "/en/etf", "/en/indices", "/en/pricing"]);
  const open = items.map((item) => `/en${item.href}`);
  expect(hrefs({ kind: "customer", email: "a@b.cz", plan: "plus", markets: false })).toEqual(open);
  expect(hrefs({ kind: "owner", markets: true })).toEqual(open);
  expect(state.tickers).toEqual([]);
});

it("asks the gated endpoint with the session cookie and never from a cache", async () => {
  const request = vi.fn(async () => Response.json({ tickers: [{ ticker: "NVDA", name: "NVIDIA Corporation", href: "/sk/company/NVDA", score: 9 }] }));
  expect(await loadTickers("sk", false, request as unknown as typeof fetch)).toEqual([{ ticker: "NVDA", name: "NVIDIA Corporation", href: "/sk/company/NVDA" }]);
  expect(request).toHaveBeenCalledWith(`${SEARCH_URL}?locale=sk`, { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
});

it("carries the free preview of the open page into the request", async () => {
  const request = vi.fn(async () => Response.json({ tickers: [] }));
  await loadTickers("en", true, request as unknown as typeof fetch);
  expect(request).toHaveBeenCalledWith(`${SEARCH_URL}?locale=en&view=free`, { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
});

it("shows loaded tickers only to the viewer and the opening they were loaded for", () => {
  const ready = (me: Extract<IdentityState, { status: "ready" }>["me"]): IdentityState => ({ status: "ready", me });
  const owner = ready({ kind: "owner", markets: true });
  const plus = ready({ kind: "customer", email: "a@b.cz", plan: "plus", markets: false });
  const viewers = [
    viewerKey({ status: "server" }, false),
    viewerKey({ status: "pending" }, false),
    viewerKey(ready({ kind: "anon", markets: false }), false),
    viewerKey(ready({ kind: "customer", email: "a@b.cz", plan: "free", markets: false }), false),
    viewerKey(ready({ kind: "customer", email: "a@b.cz", plan: "passive", markets: false }), false),
    viewerKey(plus, false),
    viewerKey(ready({ kind: "customer", email: "c@d.cz", plan: "plus", markets: false }), false),
    viewerKey(ready({ kind: "customer", email: "a@b.cz", plan: "trial", trialDaysLeft: 3, markets: false }), false),
    viewerKey(owner, false),
    viewerKey(owner, true),
  ];
  expect(new Set(viewers).size).toBe(viewers.length);
  expect(viewerKey(plus, false)).toBe(viewerKey(ready({ kind: "customer", email: "a@b.cz", plan: "plus", markets: false }), false));
  const tickers = [{ ticker: "NVDA", name: "NVIDIA Corporation", href: "/en/company/NVDA" }];
  const loaded = { viewer: viewerKey(owner, false), opening: 1, tickers };
  expect(tickersFor(loaded, viewerKey(owner, false), 1)).toBe(tickers);
  expect(tickersFor(loaded, viewerKey(owner, true), 1)).toEqual([]);
  expect(tickersFor(loaded, viewerKey(plus, false), 1)).toEqual([]);
  expect(tickersFor(loaded, viewerKey(ready({ kind: "anon", markets: false }), false), 1)).toEqual([]);
  expect(tickersFor(loaded, viewerKey(owner, false), 2)).toEqual([]);
  expect(tickersFor(null, viewerKey(owner, false), 1)).toEqual([]);
});

it("reports a failed request so the next open can ask again", async () => {
  expect(await loadTickers("en", false, (async () => new Response("{}", { status: 503 })) as unknown as typeof fetch)).toBeNull();
  expect(await loadTickers("en", false, (async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toBeNull();
  expect(await loadTickers("en", false, (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch)).toBeNull();
});

it("keeps only well-formed entries with same-site links", () => {
  expect(parseTickers(null)).toEqual([]);
  expect(parseTickers({ tickers: "NVDA" })).toEqual([]);
  expect(parseTickers({ tickers: [
    { ticker: "NVDA", name: "NVIDIA Corporation", href: "/en/company/NVDA" },
    { ticker: "BAD", name: "External", href: "https://example.com/" },
    { ticker: "BAD2", name: "Protocol relative", href: "//example.com/" },
    { ticker: 7, name: "Number", href: "/en/company/7" },
    null,
  ] })).toEqual([{ ticker: "NVDA", name: "NVIDIA Corporation", href: "/en/company/NVDA" }]);
});
