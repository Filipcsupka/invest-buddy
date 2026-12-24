import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }), usePathname: () => "/en/sign-in", useSearchParams: () => new URLSearchParams() }));
vi.mock("next/link", () => ({ default: ({ prefetch, children, href, ...rest }: { prefetch?: boolean | null; children?: React.ReactNode; href: string }) => <a href={href} data-prefetch={String(prefetch)} {...rest}>{children}</a> }));
import SignIn from "./page";

const names = ["DATA_MODE", "EODHD_PRIVATE_USE", "VENDOR_DISPLAY_LICENSE", "MARKETS_VIEWS", "ADVICE_OUTPUT", "IDEAS_PAGE", "INSIDERS_PAGE"] as const;
const saved = names.map((name) => [name, process.env[name]] as const);
beforeEach(() => { Object.assign(process.env, { MARKETS_VIEWS: "on", ADVICE_OUTPUT: "on", IDEAS_PAGE: "on", INSIDERS_PAGE: "on" }); });
afterEach(() => {
  for (const [name, value] of saved) if (value === undefined) delete process.env[name]; else process.env[name] = value;
});
const render = async (locale: "en" | "sk", query: Record<string, string> = {}) => renderToStaticMarkup(await SignIn({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) }));
const note = (html: string) => html.match(/<aside[^>]*data-asked="[^"]*"[^>]*>.*?<\/aside>/)?.[0] ?? null;

it.each([
  ["en", "/en/stocks", "stocks", "Stock screen", "Plus", "part of the Plus plan", "See the plans"],
  ["en", "/en/company/NVDA", "company", "Stock screen", "Plus", "part of the Plus plan", "See the plans"],
  ["en", "/en/heatmap?sector=tech", "heatmap", "Sector map", "Plus", "part of the Plus plan", "See the plans"],
  ["en", "/en/track-record", "track-record", "Track record", "Plus", "part of the Plus plan", "See the plans"],
  ["en", "/en/plus-preview?page=screener", "screener", "Market lists", "Plus", "part of the Plus plan", "See the plans"],
  ["sk", "/sk/stocks", "stocks", "Prehľad akcií", "Plus", "súčasťou plánu Plus", "Pozrieť plány"],
  ["sk", "/sk/heatmap", "heatmap", "Heatmapa", "Plus", "súčasťou plánu Plus", "Pozrieť plány"],
] as const)("names the page and the plan that opens it (%s %s)", async (locale, next, key, name, chip, sentence, plans) => {
  const html = note(await render(locale, { next, mode: "sign-in" }));
  expect(html).toContain(`data-asked="${key}"`);
  expect(html).toContain('data-plan="plus"');
  expect(html).toMatch(new RegExp(`<strong>${name}</strong><span[^>]*data-chip="plus">${chip}</span>`));
  expect(html).toContain(sentence);
  expect(html).toContain(`<a href="/${locale}/pricing" data-prefetch="false">${plans}</a>`);
});

it.each([
  ["en", "/en/etf/track-record", "etf/track-record", "ETF track record", "Owner only", "private to the site owner"],
  ["en", "/en/sizing", "sizing", "Sizing guide", "Owner only", "private to the site owner"],
  ["en", "/en/plus-preview?page=sizing", "sizing", "Sizing guide", "Owner only", "No plan opens it"],
  ["sk", "/sk/etf/track-record", "etf/track-record", "História výsledkov ETF", "Len pre vlastníka", "len pre vlastníka"],
  ["sk", "/sk/sizing", "sizing", "Sprievodca veľkosťou pozície", "Len pre vlastníka", "Neotvára ju žiadny plán"],
] as const)("names an owner-only page without offering a plan (%s %s)", async (locale, next, key, name, chip, sentence) => {
  process.env.EODHD_PRIVATE_USE = "on";
  const html = note(await render(locale, { next, mode: "sign-in" }));
  expect(html).toContain(`data-asked="${key}"`);
  expect(html).toContain('data-plan="owner"');
  expect(html).toContain(`<strong>${name}</strong>`);
  expect(html).toContain(`>${chip}</span>`);
  expect(html).toContain(sentence);
  expect(html).not.toMatch(/Plus|Passive|Pasívny|pricing/);
});

it.each([["en", "Passive", "part of the Passive and Plus plans"], ["sk", "Pasívny", "súčasťou plánov Pasívny a Plus"]] as const)("names Passive for fund and market pages (%s)", async (locale, chip, sentence) => {
  process.env.EODHD_PRIVATE_USE = "on";
  for (const [path, name] of [["etf", locale === "en" ? "ETF ratings" : "Hodnotenie ETF"], ["indices", locale === "en" ? "Indices" : "Indexy"], ["economy", null], ["calendar", null]] as const) {
    const html = note(await render(locale, { next: `/${locale}/${path}` }));
    expect(html, path).toContain('data-plan="passive"');
    expect(html, path).toMatch(new RegExp(`data-chip="plus">${chip}</span>`));
    expect(html, path).toContain(sentence);
    if (name) expect(html, path).toContain(`<strong>${name}</strong>`);
  }
});

it.each([["en", "Free account", "opens with a free account"], ["sk", "Bezplatný účet", "otvára s bezplatným účtom"]] as const)("says a free account opens the licensed market views (%s)", async (locale, chip, sentence) => {
  Object.assign(process.env, { EODHD_PRIVATE_USE: "off", VENDOR_DISPLAY_LICENSE: "on" });
  const html = note(await render(locale, { next: `/${locale}/indices` }));
  expect(html).toContain('data-plan="free"');
  expect(html).toMatch(new RegExp(`data-chip="free">${chip}</span>`));
  expect(html).toContain(sentence);
});

it.each([
  ["no next", {}],
  ["the home page", { next: "/en" }],
  ["the dashboard", { next: "/en/dashboard" }],
  ["an open page", { next: "/en/methodology" }],
  ["an owner page", { next: "/en/owner" }],
  ["the account page", { next: "/en/account" }],
  ["an off-site address", { next: "https://example.com/en/stocks" }],
  ["a protocol-relative address", { next: "//example.com/en/stocks" }],
  ["an unknown preview", { next: "/en/plus-preview?page=owner" }],
] as const)("shows no page note for %s", async (_name, query) => {
  const html = await render("en", query);
  expect(note(html)).toBeNull();
  expect(html).not.toMatch(/The page you asked for/);
});

it.each(["on", "off"] as const)("stored data, markets %s: an ETF research page is private to the owner and offers no plan", async (markets) => {
  Object.assign(process.env, { DATA_MODE: "db", EODHD_PRIVATE_USE: "on", MARKETS_VIEWS: markets });
  for (const [locale, name, sentence] of [["en", "Model research notes", "No plan opens it"], ["sk", "Poznámky výskumného modelu", "Neotvára ju žiadny plán"]] as const) {
    const html = note(await render(locale, { next: `/${locale}/etf/VWCE`, mode: "sign-in" }));
    expect(html).toContain('data-plan="owner"');
    expect(html).toContain(`<strong>${name}</strong>`);
    expect(html).toContain(sentence);
    expect(html).not.toMatch(/Plus|Passive|Pasívny|pricing/);
  }
});

it.each(["en", "sk"] as const)("stored data: an area that is switched off gets no page note and no plan offer (%s)", async (locale) => {
  Object.assign(process.env, { DATA_MODE: "db", EODHD_PRIVATE_USE: "on", MARKETS_VIEWS: "off", ADVICE_OUTPUT: "off" });
  for (const path of ["calendar", "indices", "economy", "news", "congress", "screener", "etf/fund/vwce-xetra/holdings", "sizing", "ideas", "plus-preview?page=calendar"]) {
    expect(note(await render(locale, { next: `/${locale}/${path}`, mode: "sign-in" })), path).toBeNull();
  }
  expect(note(await render(locale, { next: `/${locale}/etf` }))).toContain('data-plan="passive"');
  process.env.MARKETS_VIEWS = "on";
  expect(note(await render(locale, { next: `/${locale}/calendar` }))).toContain('data-plan="passive"');
  expect(note(await render(locale, { next: `/${locale}/etf/fund/vwce-xetra/holdings` }))).toContain('data-asked="etf" data-plan="passive"');
});
