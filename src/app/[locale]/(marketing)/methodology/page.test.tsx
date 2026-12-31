import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { RULESET_DATE, RULESET_VERSION } from "@/config/rules";
import { messages } from "@/i18n/messages";
import Methodology from "./page";

const props = (locale: string) => ({ params: Promise.resolve({ locale }) });
const originalMode = process.env.DATA_MODE;
afterEach(() => { process.env.DATA_MODE = originalMode; });

describe("methodology page", () => {
  it.each(["en", "sk"] as const)("explains drawdown Buy, broken thesis, benchmark holdings and sources (%s)", async (locale) => {
    const html = renderToStaticMarkup(await Methodology(props(locale)));
    expect(html).toContain('id="drawdown"');
    expect(html).toContain(locale === "en" ? "In portfolio" : "V portfóliu");
    expect(html).toContain(locale === "en" ? "Criteria broken" : "Kritériá porušené");
    expect(html).toContain("252");
    expect(html).toContain("63");
    expect(html).toContain("SPY");
    expect(html).toContain("bauer.uh.edu/tgeorge");
  });
  it.each([["en", "ETF rating", "Sources for the criteria"], ["sk", "Hodnotenie ETF", "Neúplné údaje"]])("documents stored ETF rules in %s", async (locale, title, phrase) => {
    const html = renderToStaticMarkup(await Methodology(props(locale)));
    expect(html).toContain('id="etf-rating"');
    expect(html).toContain(title);
    expect(html).toContain(phrase);
    expect(html).toContain("etf-v3-2026-11-13");
    for (const symbol of ["ACWI.US", "URTH.US", "IUSQ.XETRA", "EUNL.XETRA"]) expect(html).toContain(symbol);
    expect(html).toContain(locale === "en" ? "currency-matched ETF price series" : "Svetové fondy sa porovnávajú s cenami ETF v rovnakej mene");
    expect(html).toContain("The Journal of Wealth Management");
    expect(html).not.toContain("abstract_id=962461");
    expect(html).not.toContain("eodhd.com");
  });
  it.each([
    ["en", ["Cost, Size and two of Liquidity", "Cost (20)", "TER at or below 0.10", "fewer than 70 evidenced points", "more than 30 days", "ISIN mismatch", "not_etf", "insufficient-data results hide the percentage"]],
    ["sk", ["nákladoch, veľkosti a aspoň o dvoch z týchto skupín", "Náklady (20)", "TER do 0,10", "menej ako 70 hodnotených bodov", "viac ako 30 dňami", "nezhodou ISIN", "produkt, ktorý nie je ETF", "„Nedostatok údajov“ sa percento nezobrazuje"]],
  ] as const)("explains ETF evidence and hidden percentages in %s", async (locale, phrases) => {
    const html = renderToStaticMarkup(await Methodology(props(locale)));
    for (const phrase of phrases) expect(html).toContain(phrase);
    expect(html).not.toContain(locale === "en" ? "Cost (10):" : "Náklady (10):");
  });
  it.each(["en", "sk"] as const)("shows version, band steps, worked figures, limits and data provider in %s", async (locale) => {
    process.env.DATA_MODE = "db";
    const html = renderToStaticMarkup(await Methodology(props(locale)));
    expect(html).toContain(RULESET_VERSION);
    expect(html).toContain(RULESET_DATE);
    for (const n of ["72", "60", "48"]) expect(html).toContain(n);
    expect(html).toContain("Twelve Data");
    const worked = html.match(/<section[^>]*aria-labelledby="worked"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(worked).toMatch(/data-score="data"[\s\S]*?7\/10[\s\S]*?data-score="technical"[\s\S]*?0\/10/);
    expect(worked).toMatch(/data-score="data"[\s\S]*?4\/10[\s\S]*?data-score="technical"[\s\S]*?10\/10/);
    const m = messages[locale].methodology;
    expect(html).toContain(m.limitsTitle);
    expect(html).toContain(m.workedTitle);
    expect(html).not.toMatch(/\{(version|date)\}/);
  });

  it.each(["en", "sk"] as const)("opens with five lines on how to read a score, in rule-state words (%s)", async (locale) => {
    const html = renderToStaticMarkup(await Methodology(props(locale)));
    const m = messages[locale];
    const read = html.match(/<section[^>]*aria-labelledby="read"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(read).toContain(m.methodology.readTitle);
    expect(read.match(/<li>/g)).toHaveLength(5);
    for (const label of Object.values(m.status.labels)) expect(read).toContain(label);
    expect(read).not.toMatch(/\{\w+\}/);
    expect(html.indexOf('id="read"')).toBeLessThan(html.indexOf('id="decision"'));
    expect(html.indexOf('id="decision"')).toBeLessThan(html.indexOf('id="verdicts"'));
  });

  it.each(["en", "sk"] as const)("keeps verdict words inside the mapping table only (%s)", async (locale) => {
    const html = renderToStaticMarkup(await Methodology(props(locale)));
    const m = messages[locale];
    const verdicts = html.match(/<section[^>]*aria-labelledby="verdicts"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(verdicts).toContain(`<h2 id="verdicts">${m.methodology.verdictMap.title}</h2>`);
    expect(verdicts).toContain("data-verdict-states");
    expect(verdicts.match(/<tr data-verdict="/g)).toHaveLength(5);
    const outside = html.replace(verdicts, "").replace(/<[^>]+>/g, " ");
    expect(outside).not.toMatch(locale === "en" ? /\b(Buy|Hold|Thesis broken|Insufficient data|Current verdict)\b/ : /(Kúpiť|Držať|Téza porušená|Aktuálne rozhodnutie)/);
    const decision = html.match(/<section[^>]*aria-labelledby="decision"[\s\S]*?<\/section>/)?.[0] ?? "";
    for (const state of ["setup", "wait", "broken", "insufficient"] as const) expect(decision).toContain(m.status.labels[state]);
    expect(decision).not.toMatch(/\{\w+\}/);
  });

  it.each([["en", "max points", "Track record (Plus)"], ["sk", "max. bodov", "História výsledkov (Plus)"]] as const)("gives the score tiles a unit and labels the gated button (%s)", async (locale, unit, button) => {
    const html = renderToStaticMarkup(await Methodology(props(locale)));
    expect(html.match(new RegExp(`<dd class="rp-kpi-value num">(10|5)</dd><dd class="rp-kpi-note">${unit.replace(".", "\\.")}</dd>`, "g"))).toHaveLength(3);
    expect(html).toContain(`href="/${locale}/track-record">${button}</a>`);
    expect(readFileSync("src/app/[locale]/(marketing)/methodology/page.tsx", "utf8")).toMatch(/href=\{`\/\$\{locale\}\/track-record`\} prefetch=\{false\}/);
  });

  it.each(["en", "sk"] as const)("lists the drawdown conditions instead of one paragraph (%s)", async (locale) => {
    const html = renderToStaticMarkup(await Methodology(props(locale)));
    const drawdown = html.match(/<section[^>]*aria-labelledby="drawdown"[\s\S]*?<\/section>/)?.[0] ?? "";
    expect(drawdown.match(/<ul class="rp-list">[\s\S]*?<\/ul>/)?.[0].match(/<li>/g)).toHaveLength(messages[locale].methodology.drawdownPoints.length);
    for (const text of [...html.matchAll(/<p class="prose">([^<]*)<\/p>/g)].map((match) => match[1]!)) expect(text.length, text.slice(0, 40)).toBeLessThan(520);
  });

  it("derives the rules date from the version strings", () => {
    expect(RULESET_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(RULESET_VERSION).toContain(RULESET_DATE);
  });

  it("keeps placeholders and figures identical in EN and SK", () => {
    for (const key of ["versionLine", "workedBody", "workedCap", "limitsBody", "dataBodyLive"] as const) {
      const en = messages.en.methodology[key];
      const sk = messages.sk.methodology[key];
      expect(sk.match(/\{\w+\}/g) ?? []).toEqual(en.match(/\{\w+\}/g) ?? []);
    }
    for (const key of ["workedBody", "workedCap"] as const) {
      const figures = (text: string) => (text.match(/\d+/g) ?? []).filter((n) => n !== "2026" && n !== "9");
      expect(figures(messages.sk.methodology[key])).toEqual(figures(messages.en.methodology[key]));
    }
    expect(messages.sk.status.legendMissing.match(/\d+/g)).toEqual(messages.en.status.legendMissing.match(/\d+/g));
  });
});
