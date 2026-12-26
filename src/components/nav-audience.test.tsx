import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import type { IdentityState } from "./auth/identity-store";

const state = vi.hoisted(() => ({ current: { status: "pending" } as IdentityState }));
vi.mock("next/navigation", () => ({ usePathname: () => "/en/dashboard" }));
vi.mock("./auth/identity-store", async (importOriginal) => ({ ...(await importOriginal<typeof import("./auth/identity-store")>()), useIdentity: () => state.current }));
vi.mock("@/data/store", () => ({ latestScores: async () => ({ rows: [], sample: false, lastUpdated: null, stale: false }) }));
import { Nav } from "./nav";

const saved = { markets: process.env.MARKETS_VIEWS, use: process.env.EODHD_PRIVATE_USE, insiders: process.env.INSIDERS_PAGE, advice: process.env.ADVICE_OUTPUT };
afterEach(() => {
  state.current = { status: "pending" };
  for (const [key, value] of [["MARKETS_VIEWS", saved.markets], ["EODHD_PRIVATE_USE", saved.use], ["INSIDERS_PAGE", saved.insiders], ["ADVICE_OUTPUT", saved.advice]] as const) if (value === undefined) delete process.env[key]; else process.env[key] = value;
});
const as = (me: Extract<IdentityState, { status: "ready" }>["me"]) => { state.current = { status: "ready", me }; };
const links = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]!);
const paid = ["news", "congress", "insiders", "screener"];
const publicRoutes = ["etf", "indices", "economy", "calendar"];

it.each(["en", "sk"] as const)("locks paid sections for free and anonymous viewers (%s)", (locale) => {
  Object.assign(process.env, { MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on", INSIDERS_PAGE: "on" });
  for (const me of [{ kind: "anon", markets: false }, { kind: "customer", email: "a@b.cz", plan: "free", markets: false }] as const) {
    as(me);
    const html = renderToStaticMarkup(<Nav locale={locale} />);
    const hrefs = links(html);
    expect(html).toContain("nav-links");
    for (const route of paid) {
      expect(hrefs).not.toContain(`/${locale}/${route}`);
      expect(hrefs).toContain(`/${locale}/plus-preview?page=${encodeURIComponent(route)}`);
    }
    for (const route of publicRoutes) {
      expect(hrefs, route).toContain(`/${locale}/${route}`);
      expect(hrefs, route).not.toContain(`/${locale}/plus-preview?page=${route}`);
    }
    expect(hrefs.some((href) => href.includes("etf/track-record") || href.includes("etf%2Ftrack-record"))).toBe(false);
  }
});

it.each(["en", "sk"] as const)("opens the sections for owner, Plus and active trial (%s)", (locale) => {
  Object.assign(process.env, { MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on", INSIDERS_PAGE: "on" });
  for (const me of [{ kind: "owner", markets: true }, { kind: "customer", email: "a@b.cz", plan: "plus", markets: false }, { kind: "customer", email: "a@b.cz", plan: "trial", trialDaysLeft: 3, markets: false }] as const) {
    as(me);
    const hrefs = links(renderToStaticMarkup(<Nav locale={locale} />));
    for (const route of ["dashboard", "stocks", "heatmap", "track-record", ...paid, ...publicRoutes, "methodology", "pricing"]) expect(hrefs).toContain(`/${locale}/${route}`);
    expect(hrefs).not.toContain(`/${locale}/portfolio`);
    // The ETF track record measures the research model's picks: owner only, and customers never receive the link.
    if (me.kind === "owner") expect(hrefs).toContain(`/${locale}/etf/track-record`);
    else expect(hrefs.some((href) => href.includes("etf/track-record") || href.includes("etf%2Ftrack-record"))).toBe(false);
  }
});

it.each(["plus", "trial"] as const)("labels only paid links Plus for %s customers", (plan) => {
  Object.assign(process.env, { MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on", INSIDERS_PAGE: "on" });
  as({ kind: "customer", email: "a@b.cz", plan, markets: false });
  const html = renderToStaticMarkup(<Nav locale="en" />);
  for (const route of ["stocks", "heatmap", "track-record", ...paid, ...publicRoutes]) {
    const link = html.match(new RegExp(`<a[^>]*href="/en/${route}"[^>]*>[\\s\\S]*?<\\/a>`))?.[0];
    expect(link, route).toContain(publicRoutes.includes(route) ? 'data-tier="free"' : 'data-tier="plus"');
  }
});

it("accepts Free and Plus from /api/me and rejects the retired plan value", async () => {
  const { parseMe } = await import("./auth/identity-store");
  for (const plan of ["free", "plus"]) {
    expect(parseMe({ kind: "customer", email: "a@b.cz", plan })).toEqual({ kind: "customer", email: "a@b.cz", plan, markets: false });
  }
  expect(parseMe({ kind: "customer", email: "a@b.cz", plan: "passive" })).toBeNull();
});

it("shows insiders in Stocks when markets are off", () => {
  Object.assign(process.env, { MARKETS_VIEWS: "off", EODHD_PRIVATE_USE: "on", INSIDERS_PAGE: "on" });
  as({ kind: "customer", email: "a@b.cz", plan: "plus", markets: false });
  const html = renderToStaticMarkup(<Nav locale="en" />);
  expect(links(html)).toContain("/en/insiders");
  expect(links(html)).not.toContain("/en/indices");
});

it("never offers Forex, Crypto, or the old scanner link", () => {
  Object.assign(process.env, { MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on" });
  as({ kind: "owner", markets: true });
  const html = renderToStaticMarkup(<Nav locale="en" />);
  for (const route of ["forex", "crypto", "scanner"]) expect(links(html)).not.toContain(`/en/${route}`);
});

const groups = (html: string) => [...html.matchAll(/<nav aria-label="([^"]+)"[^>]*>[\s\S]*?<\/nav>/g)].map((match) => ({ label: match[1]!, html: match[0] }));
const viewers = { owner: { kind: "owner", markets: true }, plus: { kind: "customer", email: "a@b.cz", plan: "plus", markets: false }, free: { kind: "customer", email: "a@b.cz", plan: "free", markets: false }, anon: { kind: "anon", markets: false } } as const;

it.each(["en", "sk"] as const)("offers no broker connection and no coming-later group (%s)", (locale) => {
  for (const me of Object.values(viewers)) {
    as(me);
    const html = renderToStaticMarkup(<Nav locale={locale} />);
    expect(html).not.toMatch(/broker|Coming later|Neskôr|nav-later/i);
  }
});

it.each([["en", "Method and plans"], ["sk", "Metodika a plány"]] as const)("puts Method and plans right under Dashboard for visitors and last for signed-in accounts (%s)", (locale, label) => {
  Object.assign(process.env, { MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on", INSIDERS_PAGE: "on" });
  const order = () => groups(renderToStaticMarkup(<Nav locale={locale} />)).map((group) => group.label);
  expect(order()[1]).toBe(label);
  as(viewers.anon);
  expect(order()[1]).toBe(label);
  expect(order().filter((name) => name === label)).toHaveLength(1);
  for (const me of [viewers.owner, viewers.plus, viewers.free]) {
    as(me);
    expect(order().at(-1)).toBe(label);
    expect(order().filter((name) => name === label)).toHaveLength(1);
  }
});

it.each([
  ["en", { stocks: "Stock screen", heatmap: "Sector map", "track-record": "Track record", etf: "ETF ratings", insiders: "Insider filings", screener: "Market lists" }, "Funds"],
  ["sk", { stocks: "Prehľad akcií", heatmap: "Heatmapa", "track-record": "História výsledkov", etf: "Hodnotenie ETF", insiders: "Obchody insiderov", screener: "Trhové zoznamy" }, "Fondy"],
] as const)("uses one name per page in the %s sidebar", (locale, names, funds) => {
  Object.assign(process.env, { MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on", INSIDERS_PAGE: "on" });
  as(viewers.owner);
  const html = renderToStaticMarkup(<Nav locale={locale} />);
  for (const [route, name] of Object.entries(names)) {
    const link = html.match(new RegExp(`<a[^>]*href="/${locale}/${route}"[^>]*>[\\s\\S]*?</a>`))?.[0] ?? "";
    expect(link, route).toContain(`<span class="nav-text">${name}</span>`);
  }
  expect(groups(html).find((group) => group.html.includes(`href="/${locale}/etf"`))?.label).toBe(funds);
  expect(html).not.toMatch(/>(Screener|Scanner|ETF research|Skener trhu|Skener|Výskum ETF)</);
});

it.each(["en", "sk"] as const)("marks the Stocks and Funds groups with their area and lists Indices under Markets (%s)", (locale) => {
  Object.assign(process.env, { MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on", INSIDERS_PAGE: "on" });
  as(viewers.free);
  const html = renderToStaticMarkup(<Nav locale={locale} />);
  const group = (area: string) => html.match(new RegExp(`<nav[^>]*data-area="${area}"[^>]*>[\\s\\S]*?</nav>`))?.[0] ?? "";
  expect(group("stocks")).toContain(`/${locale}/plus-preview?page=stocks`);
  expect(group("etf")).toContain(`href="/${locale}/etf"`);
  expect(html.match(/data-area="/g)).toHaveLength(2);
  const markets = groups(html).find((item) => item.html.includes(`href="/${locale}/economy"`));
  expect(markets?.html).toContain(`href="/${locale}/indices"`);
  expect(markets?.html.indexOf(`/${locale}/indices`)).toBeLessThan(markets?.html.indexOf(`/${locale}/economy`) ?? -1);
});

it.each(["en", "sk"] as const)("shows the sizing guide to the owner only, and only with ADVICE_OUTPUT on (%s)", (locale) => {
  Object.assign(process.env, { MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on", ADVICE_OUTPUT: "on" });
  for (const me of [viewers.anon, viewers.free, viewers.plus]) {
    as(me);
    expect(links(renderToStaticMarkup(<Nav locale={locale} />)).some((href) => href.includes("sizing"))).toBe(false);
  }
  as(viewers.owner);
  expect(links(renderToStaticMarkup(<Nav locale={locale} />))).toContain(`/${locale}/sizing`);
  process.env.ADVICE_OUTPUT = "off";
  expect(links(renderToStaticMarkup(<Nav locale={locale} />)).some((href) => href.includes("sizing"))).toBe(false);
});

it.each(["en", "sk"] as const)("stored data: lists the ETF catalog and hides market pages while markets are off (%s)", (locale) => {
  Object.assign(process.env, { EODHD_PRIVATE_USE: "on", INSIDERS_PAGE: "on", MARKETS_VIEWS: "off", ADVICE_OUTPUT: "off" });
  as(viewers.free);
  const html = renderToStaticMarkup(<Nav locale={locale} />);
  const hrefs = links(html);
  for (const route of ["indices", "economy", "calendar", "news", "congress", "screener", "ideas", "sizing"]) expect(hrefs.some((href) => href.includes(route)), route).toBe(false);
  expect(hrefs).toContain(`/${locale}/etf`);
  expect(hrefs).not.toContain(`/${locale}/plus-preview?page=etf`);
  process.env.INSIDERS_PAGE = "off";
  expect(links(renderToStaticMarkup(<Nav locale={locale} />)).some((href) => href.includes("insiders"))).toBe(false);
});
