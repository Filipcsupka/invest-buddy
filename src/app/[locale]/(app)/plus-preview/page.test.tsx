import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getIdentityMessages } from "@/i18n/identity-messages";
import { getPreviewMessages } from "@/i18n/preview-messages";
import PlusPreview from "./page";

const names = ["DATA_MODE", "EODHD_PRIVATE_USE", "VENDOR_DISPLAY_LICENSE", "MARKETS_VIEWS", "ADVICE_OUTPUT", "IDEAS_PAGE", "INSIDERS_PAGE"] as const;
const saved = names.map((name) => [name, process.env[name]] as const);
beforeEach(() => { Object.assign(process.env, { MARKETS_VIEWS: "on", ADVICE_OUTPUT: "on", IDEAS_PAGE: "on", INSIDERS_PAGE: "on" }); });
afterEach(() => {
  for (const [name, value] of saved) if (value === undefined) delete process.env[name]; else process.env[name] = value;
});
const render = async (locale: "en" | "sk", page?: string) => renderToStaticMarkup(await PlusPreview({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(page ? { page } : {}) }));

it.each([["en", "Part of Plus", "SAMPLE preview", "Create free account"], ["sk", "Súčasť plánu Plus", "UKÁŽKA", "Vytvoriť bezplatný účet"]] as const)("shows the %s Plus preview without live data", async (locale, title, sample, create) => {
  const html = renderToStaticMarkup(await PlusPreview({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ page: "dashboard" }) }));
  expect(html).toContain(title);
  expect(html).toContain(sample);
  expect(html).toContain(create);
  expect(html).toContain(locale === "en" ? "Dashboard" : "Prehľad");
  expect(html).toContain(locale === "en" ? "Planned price: €9.90 per month" : "Plánovaná cena: 9,90\u00a0€ mesačne");
  expect(html).toContain(`href="/${locale}/sign-in?next=`);
  expect(html).not.toMatch(/soon|čoskoro|licen[cs]/i);
});

it("does not echo unknown page query values", async () => {
  const html = renderToStaticMarkup(await PlusPreview({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ page: "<script>" }) }));
  expect(html).not.toContain("&lt;script&gt;");
  expect(html).toContain("Part of Plus");
});

it("names the ETF track record separately from ETF ratings", async () => {
  const html = await render("en", "etf/track-record");
  expect(html).toContain("ETF track record");
  expect(html).toContain("recorded ETF research results");
});

it.each([
  ["en", "etf/track-record", "Owner only", "No plan opens this page", "Sign in"],
  ["en", "sizing", "Owner only", "No plan opens this page", "Sign in"],
  ["sk", "etf/track-record", "Len pre vlastníka", "Táto stránka nie je súčasťou žiadneho plánu", "Prihlásiť sa"],
  ["sk", "sizing", "Len pre vlastníka", "Táto stránka nie je súčasťou žiadneho plánu", "Prihlásiť sa"],
] as const)("shows an owner-only page as owner only, with no plan, price or account offer (%s %s)", async (locale, page, label, note, signIn) => {
  process.env.EODHD_PRIVATE_USE = "on";
  const html = await render(locale, page);
  expect(html).toContain(`<h1 class="title">${label}</h1>`);
  expect(html).toContain(`>${label}</span>`);
  expect(html).toContain(note);
  expect(html).toContain(`href="/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/${page}`)}&amp;mode=sign-in">${signIn}</a>`);
  expect(html.match(/sign-in\?next=/g)).toHaveLength(1);
  const head = html.slice(0, html.indexOf("<section", html.indexOf("</section>")));
  expect(head).not.toMatch(/Plus|€|Create free account|Vytvoriť bezplatný účet/);
});

it.each([
  ["stocks", "stocks", "The stock screen, part of Plus", "Stock screen"],
  ["scanner", "scanner", "The stock screen, part of Plus", "Stock screen"],
  ["company", "company", "The rule checklist for one company", "Stock screen"],
  ["heatmap", "heatmap", "Where the sample universe stands", "Sector map"],
  ["track-record", "track-record", "How the track record will look", "Track record"],
  ["dashboard", "stocks", "The stock screen, part of Plus", "Dashboard"],
  ["insiders", "insiders", "Sample insider filings", "Insider filings"],
  ["news", "news", "Sample headlines", "News"],
  ["congress", "congress", "Sample disclosures", "Congress"],
  ["ideas", "ideas", "Sample recorded events", "Ideas"],
  ["screener", "screener", "Sample market list", "Market lists"],
] as const)("renders the matching sample view for %s", async (page, sample, heading, name) => {
  const html = await render("en", page);
  expect(html).toContain(`data-sample="${sample}"`);
  expect(html).toContain(heading);
  expect(html).toMatch(new RegExp(`<h2[^>]*>${name}<span[^>]*data-chip="plus"`));
  expect(html.match(/data-sample="/g)).toHaveLength(1);
  expect(html).not.toMatch(/soon|licen[cs]|broker|Free account<\/span>/i);
});

const sampleAreas = ["insiders", "news", "congress", "ideas", "screener"] as const;
const sampleSection = (html: string) => html.slice(html.indexOf("<section", html.indexOf("</section>")));

describe.each(["en", "sk"] as const)("area sample views (%s)", (locale) => {
  const copy = getPreviewMessages(locale);
  const titles = { insiders: copy.insiders.title, news: copy.news.title, congress: copy.congress.title, ideas: copy.ideas.title, screener: copy.screener.title };

  it.each(sampleAreas)("shows %s as its own stamped sample with the tier chip in the card", async (page) => {
    const html = await render(locale, page);
    const sample = sampleSection(html);
    expect(html.match(/data-sample="/g)).toHaveLength(1);
    expect(sample).toContain(`data-sample="${page}"`);
    expect(sample).toContain(titles[page]);
    expect(sample).toMatch(new RegExp(`<div class="rp-card-meta"><span[^>]*data-chip="plus">[^<]+</span><span class="stamp">${copy.stamp}</span>`));
    expect(Object.values(copy.notes).some((note) => sample.includes(note))).toBe(true);
    expect(sample).not.toContain(getIdentityMessages(locale).plusPage.sampleNote);
    expect(sample).not.toMatch(/<a |href=|<script|<form|<input|<select|<button/);
    expect(sample).not.toMatch(/EODHD|Twelve Data|soon|čoskoro|licen[cs]|broker/i);
    expect(Buffer.byteLength(sample)).toBeLessThan(5000);
  });

  it("gives every area a different sample", async () => {
    const samples = await Promise.all(sampleAreas.map(async (page) => sampleSection(await render(locale, page))));
    expect(new Set(samples).size).toBe(sampleAreas.length);
    for (const sample of samples) expect(sample).not.toMatch(/Your panel after sign-up|Váš panel po registrácii/);
  });

  it("puts the plan that opens the area on the card chip", async () => {
    process.env.EODHD_PRIVATE_USE = "on";
    const id = getIdentityMessages(locale);
    for (const page of ["insiders", "news", "congress", "ideas", "screener"]) expect(sampleSection(await render(locale, page)), page).toContain(`data-chip="plus">${id.plus}</span><span class="stamp">`);
  });
});

it.each(["en", "sk"] as const)("shows no sample on an owner-only page (%s)", async (locale) => {
  process.env.EODHD_PRIVATE_USE = "on";
  for (const page of ["sizing", "etf/track-record"]) expect(await render(locale, page), page).not.toContain("data-sample=");
});

it.each([["en", "Part of Plus", "Plus", "€9.90"], ["sk", "Súčasť plánu Plus", "Plus", "9,90\u00a0€"]] as const)("names the Plus plan and its price on stock areas (%s)", async (locale, title, chip, price) => {
  for (const page of ["stocks", "heatmap", "track-record", "news", "congress", "insiders", "screener", "ideas"]) {
    const html = await render(locale, page);
    expect(html, page).toContain(`<h1 class="title">${title}</h1>`);
    expect(html, page).toMatch(new RegExp(`data-chip="plus">${chip}</span>`));
    expect(html, page).toContain(price);
  }
});

it.each(["en", "sk"] as const)("redirects older preview links to public pages (%s)", async (locale) => {
  process.env.EODHD_PRIVATE_USE = "on";
  for (const page of ["etf", "indices", "economy", "calendar"]) {
    await expect(render(locale, page), page).rejects.toMatchObject({ digest: `NEXT_REDIRECT;replace;/${locale}/${page};307;` });
  }
});

it.each(["en", "sk"] as const)("stored data: has no preview and no plan offer for an area that is switched off (%s)", async (locale) => {
  Object.assign(process.env, { DATA_MODE: "db", EODHD_PRIVATE_USE: "on", MARKETS_VIEWS: "off", ADVICE_OUTPUT: "off" });
  for (const page of ["calendar", "indices", "economy", "news", "congress", "screener", "sizing", "ideas"]) await expect(render(locale, page), page).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  await expect(render(locale, "etf")).rejects.toMatchObject({ digest: `NEXT_REDIRECT;replace;/${locale}/etf;307;` });
});
