import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
// Admin is the owner only (a session user id in OWNER_USER_IDS); AUTH off no longer makes every visitor admin.
const owner = vi.hoisted(() => ({ on: true, as: null as null | Record<string, unknown> }));
const current = vi.hoisted(() => ({ live: false, action: "ADD", reason: "Drawdown entry: 252-session drop", ordinarySetup: false, collectOnly: false }));
vi.mock("@/data/held-signals", () => ({ currentSignals: async (_asOf: string, tickers: string[]) => { const rows = await (await import("@/data/scored")).scoredUniverse(); return tickers.filter((symbol) => !current.collectOnly || symbol !== "NVDA").map((symbol) => ({ symbol, asOf: rows.find((row) => row.instrument.ticker === symbol)?.result.asOf, action: symbol === "NVDA" && current.live ? current.action : "WATCH", ratings: { company: "Good", entry: "Good", catalyst: "Neutral" }, confirmedFields: ["epsBeat", "revenueDeclining"], ruleHits: symbol === "NVDA" && current.live && current.reason.startsWith("Drawdown entry:") ? ["drawdown-size", "drawdown-relative", "drawdown-fundamentals", "drawdown-stabilised"].map((id) => ({ id, points: 0, matched: true })) : [], reasons: [] })); } }));
vi.mock("@/data/store", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/data/store")>();
  return { ...real, latestScores: async () => {
    const data = await real.latestScores();
    if (current.collectOnly) return { ...data, rows: data.rows.map((row) => row.instrument.ticker === "NVDA" ? { ...row, instrument: { ...row.instrument, list: "extended" as const } } : row) };
    return current.live ? { ...data, sample: false, rows: data.rows.map((row) => row.instrument.ticker === "NVDA" ? { ...row, result: { ...row.result, state: current.ordinarySetup ? "Setup met (>=18)" : "Watch", total: current.ordinarySetup ? 25 : 15, ruleHits: row.result.ruleHits.map((hit) => ({ ...hit, matched: current.ordinarySetup || ["revenue-acceleration", "earnings"].includes(hit.id), unknown: false })) } } : row) } : data;
  } };
});
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/viewer/get-viewer", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/viewer/get-viewer")>();
  return { ...real, getViewer: async () => owner.as ?? real.resolveViewer(undefined, null, owner.on) };
});
import Scanner, { generateMetadata } from "./page";
import { getStocksFilterMessages } from "@/i18n/stocks-filter-messages";
import { getWatchlistMessages } from "@/i18n/watchlist-messages";

afterEach(() => { owner.on = true; owner.as = null; current.live = false; current.action = "ADD"; current.reason = "Drawdown entry: 252-session drop"; current.ordinarySetup = false; current.collectOnly = false; });

it.each(["en", "sk"])("puts the filter bar and the results before the verdict tally and the presets (%s)", async (locale) => {
  const oldMode = process.env.DATA_MODE;
  process.env.DATA_MODE = "fixture";
  try {
    const html = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({}) }));
    expect(html).toContain(locale === "en" ? "Tickers by current verdict" : "Akcie podľa aktuálneho vyhodnotenia");
    expect(html.match(/data-state="(setup|drawdown|watch|wait|broken|insufficient)"/g)?.length).toBeGreaterThanOrEqual(6);
    const order = ['name="q"', 'name="state"', 'id="scanner-results"', 'aria-label="' + (locale === "en" ? "Tickers by current verdict" : "Akcie podľa aktuálneho vyhodnotenia") + '"', 'aria-label="' + (locale === "en" ? "Preset screens" : "Pripravené filtre") + '"'].map((part) => html.indexOf(part));
    expect(order.every((index) => index > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  } finally {
    if (oldMode === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = oldMode;
  }
});

describe("scanner route", () => {
  it.each(["on", "off"])("shows a current held Buy in the filtered table with advice %s", async (advice) => {
    const savedMode = process.env.DATA_MODE;
    const savedAdvice = process.env.ADVICE_OUTPUT;
    process.env.DATA_MODE = "fixture";
    process.env.ADVICE_OUTPUT = advice;
    current.live = true;
    try {
      const html = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ q: "NVDA", floor: "off", state: "drawdown" }) }));
      const ticker = html.indexOf('class="ticker kit-company-ticker" href="/en/company/NVDA"');
      const row = html.slice(html.lastIndexOf("<tr", ticker), html.indexOf("</tr>", ticker) + 5);
      expect(ticker).toBeGreaterThan(0);
      expect(row).toContain('data-state="drawdown"');
      expect(html.match(/id="scanner-results".*?<\/section>/)?.[0].match(/<table\b/g)).toHaveLength(1);
      expect(row).toContain(advice === "on" ? "Buy · Drawdown entry" : "Conditions met · Drawdown entry");
      expect(row).toContain('class="kit-flag" title="In portfolio"');
      expect(row).not.toContain("no signal for another purchase");
      const setupOnly = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ q: "NVDA", floor: "off", state: "setup" }) }));
      expect(setupOnly).not.toContain('class="ticker kit-company-ticker" href="/en/company/NVDA"');
      current.action = "HOLD";
      const withoutBuy = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ q: "NVDA", floor: "off" }) }));
      expect(withoutBuy).toContain('class="kit-flag" title="In portfolio"');
    } finally {
      if (savedMode === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = savedMode;
      if (savedAdvice === undefined) delete process.env.ADVICE_OUTPUT; else process.env.ADVICE_OUTPUT = savedAdvice;
    }
  });
  it.each(["en", "sk"] as const)("shows the drawdown state in the stock row and keeps the ordinary Setup label (%s)", async (locale) => {
    const savedMode = process.env.DATA_MODE;
    process.env.DATA_MODE = "fixture";
    current.live = true;
    try {
      const renderRow = async () => {
        const html = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ q: "NVDA", floor: "off", state: current.ordinarySetup ? "setup" : "drawdown" }) }));
        const ticker = html.indexOf(`class="ticker kit-company-ticker" href="/${locale}/company/NVDA"`);
        return html.slice(html.lastIndexOf("<tr", ticker), html.indexOf("</tr>", ticker) + 5);
      };
      expect(await renderRow()).toContain(locale === "en" ? "Drawdown entry" : "Vstup po poklese");
      expect(await renderRow()).toContain(locale === "en" ? "Company data" : "Údaje o firme");
      expect(await renderRow()).toContain(locale === "en" ? "Technical score" : "Technické skóre");
      expect(await renderRow()).toContain(locale === "en" ? "Data coverage" : "Dostupnosť údajov o firme");
      current.reason = "Ordinary score threshold";
      current.ordinarySetup = true;
      expect(await renderRow()).toContain(locale === "en" ? "Trend setup" : "Vstup v trende");
    } finally { if (savedMode === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = savedMode; }
  });
  it.each(["en", "sk"])("places the benchmark holding badge beside the stock state (%s)", async (locale) => {
    const saved = process.env.DATA_MODE;
    process.env.DATA_MODE = "fixture";
    try {
      const html = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ q: "NVDA", floor: "off" }) }));
      const ticker = html.indexOf(`class="ticker kit-company-ticker" href="/${locale}/company/NVDA"`);
      const row = ticker < 0 ? "" : html.slice(html.lastIndexOf("<tr", ticker), html.indexOf("</tr>", ticker) + 5);
      expect(row).toContain(locale === "en" ? "In portfolio" : "V portfóliu");
      expect(row).toMatch(/class="kit-chip-label"[^>]*>[^]*?<span class="kit-flag"/);
    } finally { if (saved === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = saved; }
  });
  it.each(["en", "sk"])("paginates sorted rows and keeps URL filters and full-set counts (%s)", async (locale) => {
    const saved = process.env.DATA_MODE;
    process.env.DATA_MODE = "fixture";
    try {
      const query = { floor: "off", source: "guide", sort: "ticker" };
      const render = async (page?: string) => renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ ...query, page }) }));
      const first = await render();
      const second = await render("2");
      const tickers = (html: string) => {
        const start = html.indexOf('id="scanner-results"');
        const results = html.slice(start, html.indexOf("</section>", start));
        return [...results.matchAll(/class="ticker kit-company-ticker" href="[^\"]*\/company\/([^\"]+)"/g)].map((match) => match[1]);
      };
      expect(tickers(first)).toHaveLength(20);
      expect(tickers(second).length).toBeGreaterThan(0);
      expect(new Set([...tickers(first), ...tickers(second)]).size).toBe(tickers(first).length + tickers(second).length);
      expect(first).toContain(`href="/${locale}/stocks?source=guide&amp;sort=ticker&amp;floor=off&amp;page=2#scanner-results"`);
      expect(second).toContain(`href="/${locale}/stocks?source=guide&amp;sort=ticker&amp;floor=off#scanner-results"`);
      expect(second).toContain(locale === "en" ? "Page 2 of 2" : "Strana 2 z 2");
      const presets = (html: string) => html.match(/<nav class="[^"]*presets[^"]*"[^>]*>[\s\S]*?<\/nav>/)?.[0];
      expect(presets(first)).toBeDefined();
      expect(presets(first)).toBe(presets(second));
      for (const state of ["setup", "drawdown", "watch", "wait", "broken", "insufficient"]) {
        const count = (html: string) => html.match(new RegExp(`data-state="${state}"[^>]*>.*?kit-count-final">(\\d+)`))?.[1];
        expect(count(first)).toMatch(/^\d+$/);
        expect(count(first)).toBe(count(second));
      }
      expect(await render("999")).toContain(locale === "en" ? "Page 2 of 2" : "Strana 2 z 2");
      expect(tickers(await render("invalid"))).toEqual(tickers(first));
    } finally {
      if (saved === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = saved;
    }
  });

  it("is visible without the paywall flag, with Paid badges for admin on the advanced filters and the streak", async () => {
    const saved = { PAYWALL: process.env.PAYWALL, AUTH: process.env.AUTH, DATA_MODE: process.env.DATA_MODE };
    process.env.PAYWALL = "off";
    delete process.env.AUTH;
    process.env.DATA_MODE = "fixture";
    owner.on = true;
    try {
      for (const locale of ["en", "sk"]) {
        const markup = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({}) }));
        expect(markup).toContain('data-tier-badge="scanner-filters-advanced"');
        expect(markup).toContain('data-tier-badge="scanner-streak"');
        expect(markup).toContain('name="min"');
        expect(markup).toContain('name="sort"');
        expect(markup).not.toContain("data-tier-lock");
      }
    } finally {
      owner.on = true;
      for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    }
  });

  it("private use on: a non-owner cannot render fixture stock scores with either licence setting", async () => {
    const privateUse = "on";
    const saved = { mode: process.env.DATA_MODE, privateUse: process.env.EODHD_PRIVATE_USE, licence: process.env.VENDOR_DISPLAY_LICENSE };
    owner.on = false;
    process.env.DATA_MODE = "fixture";
    process.env.EODHD_PRIVATE_USE = privateUse;
    try {
      for (const licence of ["on", "off"]) {
        process.env.VENDOR_DISPLAY_LICENSE = licence;
        await expect(Scanner({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({}) })).rejects.toThrow(/404|NOT_FOUND/);
      }
    } finally {
      owner.on = true;
      for (const [key, value] of [["DATA_MODE", saved.mode], ["EODHD_PRIVATE_USE", saved.privateUse], ["VENDOR_DISPLAY_LICENSE", saved.licence]] as const)
        if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });

  it.each([
    ["anonymous", { tier: "free", preview: false }],
    ["free", { tier: "free", preview: false, userId: "6", plan: "free" }],
    ["passive", { tier: "free", preview: false, userId: "5", plan: "passive" }],
  ] as const)("db mode: %s never renders stored stock scores, whatever the licence and private-use flags", async (_name, who) => {
    const saved = { mode: process.env.DATA_MODE, privateUse: process.env.EODHD_PRIVATE_USE, licence: process.env.VENDOR_DISPLAY_LICENSE };
    owner.as = who;
    process.env.DATA_MODE = "db";
    try {
      for (const privateUse of ["on", "off"])
        for (const licence of ["on", "off"]) {
          process.env.EODHD_PRIVATE_USE = privateUse;
          process.env.VENDOR_DISPLAY_LICENSE = licence;
          await expect(Scanner({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({}) }), `${privateUse} ${licence}`).rejects.toThrow(/404|NOT_FOUND/);
        }
    } finally {
      for (const [key, value] of [["DATA_MODE", saved.mode], ["EODHD_PRIVATE_USE", saved.privateUse], ["VENDOR_DISPLAY_LICENSE", saved.licence]] as const)
        if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });

  it("renders a filtered fixture row and marks query URLs noindex", async () => {
    const paywall = process.env.PAYWALL;
    const mode = process.env.DATA_MODE;
    process.env.PAYWALL = "on";
    process.env.DATA_MODE = "fixture";
    try {
      const props = { params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ q: "NVDA" }) };
      const markup = renderToStaticMarkup(await Scanner(props));
      expect(markup).toContain('name="q"');
      expect(markup).toContain('value="NVDA"');
      expect(markup).toContain('data-paywall-candidate="scanner-rows-full"');
      expect(markup).toContain('href="/en/company/NVDA"');
      const rows = markup.slice(markup.indexOf('id="scanner-results"'), markup.indexOf("</section>", markup.indexOf('id="scanner-results"')));
      expect(rows).toContain('href="/en/company/NVDA"');
      expect(rows).not.toContain('href="/en/company/AMD"');
      const metadata = await generateMetadata(props);
      expect(metadata.robots).toEqual({ index: false, follow: true });
      expect(metadata.alternates?.canonical).toBe("/en/stocks");
    } finally {
      if (paywall === undefined) delete process.env.PAYWALL; else process.env.PAYWALL = paywall;
      if (mode === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = mode;
    }
  });

  it.each(["en", "sk"] as const)("keeps the filters in a GET form and opens the extra ones only when one is set (%s)", async (locale) => {
    const saved = process.env.DATA_MODE;
    process.env.DATA_MODE = "fixture";
    try {
      const render = async (query: Record<string, string>) => renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) }));
      const form = (html: string) => html.slice(html.indexOf("<form"), html.indexOf("</form>"));
      const t = getStocksFilterMessages(locale);
      const plain = form(await render({ q: "NV" }));
      expect(plain).toContain('value="NV"');
      expect(plain).toMatch(new RegExp(`<details class="[^"]*"><summary>${t.more}</summary>`));
      expect(plain).toContain('name="min"');
      const advanced = form(await render({ min: "10", sort: "ticker" }));
      expect(advanced).toMatch(/<details class="[^"]*" open=""><summary>/);
      expect(advanced).toContain(t.moreActive.replace("{n}", "2"));
      const sorted = form(await render({ sort: "coverage", dir: "asc" }));
      expect(sorted).not.toContain('name="dir"');
      expect(sorted.match(/<select name="sort">.*?<\/select>/)?.[0]).not.toContain('value="state"');
    } finally {
      if (saved === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = saved;
    }
  });

  it.each(["en", "sk"] as const)("gives every result row a watchlist star and a filterable ticker (%s)", async (locale) => {
    const saved = process.env.DATA_MODE;
    process.env.DATA_MODE = "fixture";
    try {
      const html = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ floor: "off" }) }));
      const start = html.indexOf('id="scanner-results"');
      const results = html.slice(start, html.indexOf("</section>", start));
      const tickers = [...results.matchAll(/<tr[^>]* data-ticker="([^"]+)"/g)].map((match) => match[1]);
      expect(tickers).toHaveLength(20);
      for (const ticker of tickers) expect(results).toContain(`aria-label="${getWatchlistMessages(locale).star.replace("{ticker}", ticker)}"`);
      expect(html).toContain('aria-controls="scanner-results"');
      expect(html).toContain(getStocksFilterMessages(locale).watchlist);
    } finally {
      if (saved === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = saved;
    }
  });

  it("renders a collapsed disclosure with the decision checks and coverage in the result row", async () => {
    vi.stubEnv("DATA_MODE", "fixture");
    try {
      const markup = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ q: "NVDA", sort: "technical" }) }));
      const row = markup.match(/<tr[^>]+data-ticker="NVDA"[^>]*>.*?<\/tr>/)?.[0];
      expect(row).toMatch(/<details class="[^"]+"><summary aria-label="Show all checks for NVDA">Show all checks<\/summary>/);
      expect(row?.match(/<th scope="row".*?<\/th>/)?.[0]).not.toContain("<details");
      expect(row?.match(/class="kit-scorepair"/g)).toHaveLength(1);
      expect(row?.match(/class="kit-coverage-text"/g)).toHaveLength(2);
      expect(row).toContain("Company data at least 6/10");
      expect(row).toContain("Stabilisation");
      expect(row).toContain('aria-label="Technical coverage:');
      expect(markup).toContain('id="scanner-sort-technical" scope="col" aria-sort="descending"');
      expect(markup).toContain('href="/en/stocks?q=NVDA&amp;sort=technical&amp;dir=asc#scanner-results"');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each([["en", "No signal yet (collect-only list)"], ["sk", "Zatiaľ bez signálu (iba zber údajov)"]])("labels a collect-only result without a current signal in %s", async (locale, label) => {
    vi.stubEnv("DATA_MODE", "fixture");
    current.collectOnly = true;
    try {
      const markup = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ q: "NVDA" }) }));
      const row = markup.match(/<tr[^>]+data-ticker="NVDA"[^>]*>.*?<\/tr>/)?.[0];
      expect(row).toContain(`class="kit-chip-label">${label}</span>`);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each([
    ["visitor", { tier: "free", preview: false }, false],
    ["visitor with the paywall off", { tier: "paid", preview: false }, false],
    ["Plus", { tier: "paid", preview: false, plan: "plus", userId: "u1" }, false],
    ["owner in preview", { tier: "free", preview: true, owner: true }, false],
    ["owner", { tier: "admin", preview: false, owner: true }, true],
  ] as const)("shows Guide filters and Core rules according to owner access for %s", async (_, viewer, ownerFilters) => {
    vi.stubEnv("DATA_MODE", "fixture");
    owner.as = viewer;
    try {
      const markup = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ q: "NVDA" }) }));
      const form = markup.match(/<form\b.*?<\/form>/)?.[0] ?? "";
      expect(form).toContain('name="q"');
      for (const control of ['name="min"', 'name="max"', 'name="f"', 'name="t"', 'name="m"', 'value="f"', 'value="t"', 'value="m"']) {
        expect(form.includes(control)).toBe(ownerFilters);
      }
      expect(markup.includes("Core rules · data")).toBe(ownerFilters);
      expect(markup.includes("sort=coverage")).toBe(viewer.tier !== "free");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("keeps search and floor parameters in state summary links", async () => {
    const saved = process.env.DATA_MODE;
    process.env.DATA_MODE = "fixture";
    try {
      const markup = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ q: "NVDA", floor: "off", state: "watch" }) }));
      expect(markup).toContain('href="/en/stocks?q=NVDA&amp;state=watch&amp;floor=off#scanner-results"');
      expect(markup).toMatch(/aria-label="Show \d+ tickers? in Watch"/);
      expect(markup).toContain('id="scanner-results"');
    } finally {
      if (saved === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = saved;
    }
  });

  it("uses the current verdict for summary counts", async () => {
    const saved = process.env.DATA_MODE;
    process.env.DATA_MODE = "fixture";
    try {
      const markup = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ q: "NVDA", floor: "off" }) }));
      for (const state of ["setup", "drawdown", "watch", "wait", "broken", "insufficient"]) {
        const tile = markup.match(new RegExp(`<a[^>]+data-state="${state}"[^>]*>(.*?)</a>`))?.[1];
        expect(tile).toBeDefined();
        expect(tile?.match(/kit-count-final">(\d+)/)?.[1]).toBe(state === "watch" ? "1" : "0");
      }
    } finally {
      if (saved === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = saved;
    }
  });

  it("shows owner presets and Core rules with a verdict on every row, EN and SK", async () => {
    const paywall = process.env.PAYWALL;
    const mode = process.env.DATA_MODE;
    process.env.PAYWALL = "on";
    process.env.DATA_MODE = "fixture";
    try {
      const out: Record<string, string> = {};
      for (const locale of ["en", "sk"]) {
        out[locale] = renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ preset: "trend-volume" }) }));
        expect(out[locale]).toContain(`href="/${locale}/stocks?preset=growth-earnings"`);
        expect(out[locale]).toContain('name="preset" value="trend-volume"');
        expect(out[locale]).toContain('aria-current="true"');
        expect(out[locale]).toMatch(/\d+\/9 · \d+\/9/);
        const rowsShown = [...out[locale].matchAll(/<tbody>(.*?)<\/tbody>/g)]
          .flatMap((match) => match[1].split("</tr>").filter((r) => r.includes("data-state=")));
        expect(rowsShown.length).toBeGreaterThan(0);
        for (const r of rowsShown) expect(r).toMatch(/\d+\/9 · \d+\/9/);
      }
      expect(out.en).toContain("Core rules · data");
      expect(out.en).toContain("3 rules");
      expect(out.sk).toContain("Základné pravidlá · údaje");
      expect(out.sk).toContain("3 pravidlá");
    } finally {
      if (paywall === undefined) delete process.env.PAYWALL; else process.env.PAYWALL = paywall;
      if (mode === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = mode;
    }
  });
});
