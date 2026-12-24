import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PASSIVE_PRICE, PLUS_PRICE, formatEur } from "@/app/[locale]/pricing/plans";
import { dualWords } from "@/i18n/dual-score";
import { getMessages } from "@/i18n";
import { getPathMessages } from "@/i18n/path-messages";
import { getWelcomeMessages } from "@/i18n/welcome-messages";
import { getWelcomeStoryMessages } from "@/i18n/welcome-messages-story";
import { sampleRows, specimenRow } from "./sample-data";
import { ScoreStory, WelcomeHero } from "./sections";
import { Story } from "./story";
import { Checklist, ScannerSample, UniverseGlance } from "./story-visuals";

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ");
const leaves = (value: unknown): string[] => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(leaves) : []);
const freeClaims = /free account[^.]*\b(scanner|stock screen|score history|watchlist|saved screens|every area)|(scanner|stock screen|scores?|score history|watchlist|saved screens)[^.]*\b(stays? free|in a free account|free in every plan)|bezplatn\w+ úč\w+[^.]*\b(skener|prehľad akcií|histór\w+ skóre|každú oblasť)|(skener|prehľad akcií|skóre)[^.]*\b(v bezplatnom účte|zadarmo v každom pláne)/i;

describe.each(["en", "sk"] as const)("home below the hero (%s)", (locale) => {
  const html = renderToStaticMarkup(<Story locale={locale} />);
  const page = renderToStaticMarkup(<><WelcomeHero locale={locale} /><Story locale={locale} /></>);

  it("renders six sections and the sign-up close", () => {
    const ids = [...page.matchAll(/<section[^>]*aria-labelledby="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toEqual(["welcome-title", "story-title", "facts-title", "record-title", "plans-title", "faq-title", "join-title"]);
  });

  it("lists the three plans with the pricing page prices and a link to pricing", () => {
    const plans = html.match(/<section[^>]*id="plans"[\s\S]*?<\/section>/)?.[0] ?? "";
    const paths = getPathMessages(locale).paths;
    expect([...plans.matchAll(/<li data-plan="([^"]+)"/g)].map((match) => match[1])).toEqual(["overview", "passive", "active"]);
    for (const id of ["overview", "passive", "active"] as const) {
      expect(text(plans)).toContain(paths[id].plan);
      expect(text(plans)).toContain(paths[id].body);
    }
    for (const price of [PASSIVE_PRICE, PLUS_PRICE]) {
      expect(text(plans)).toContain(text(formatEur(locale, price.monthlyEur)));
      expect(text(plans)).toContain(text(formatEur(locale, price.yearlyEur)));
    }
    expect(plans).toContain(`href="/${locale}/pricing"`);
    expect(plans).not.toMatch(/<table/);
  });

  it("makes no claim that the free account includes the stock area", () => {
    expect(text(page)).not.toMatch(freeClaims);
    for (const value of [...leaves(getWelcomeMessages(locale)), ...leaves(getWelcomeStoryMessages(locale))]) expect(value).not.toMatch(freeClaims);
    expect(text(page)).not.toMatch(/14-day|14-dňov|trial|skúšobn/i);
  });

  it("walks through the two scores out of 10 with macro context out of 5", () => {
    const story = renderToStaticMarkup(<ScoreStory locale={locale} />);
    const row = specimenRow();
    const words = dualWords(locale);
    for (const key of ["data", "technical"] as const) {
      expect(story).toMatch(new RegExp(`data-score="${key}"[\\s\\S]*?${words[key]}[\\s\\S]*?>${row.scores[key].earned}/10<`));
    }
    expect(story).toMatch(new RegExp(`data-score="macro"[\\s\\S]*?${row.scores.macro.earned}/5`));
    expect(text(story)).toContain(getMessages(locale).states[row.state]);
    expect(story).not.toContain("data-w=\"story\"");
  });

  it("uses plural forms for rule points", () => {
    const story = text(renderToStaticMarkup(<ScoreStory locale={locale} />));
    expect(story).toContain(locale === "en" ? "1 point" : "1 bod");
    expect(story).toContain(locale === "en" ? "4 points" : "4 body");
    expect(story).not.toMatch(/\b1 points\b|\b4 bodov\b/);
  });

  it("says what each data source shows today", () => {
    const sources = getWelcomeStoryMessages(locale).open.sources;
    for (const source of sources) expect(source.status).not.toMatch(/shown on the site|zobrazené na stránke/i);
    for (const source of sources) expect(text(html)).toContain(source.status);
  });
});

describe("sample universe", () => {
  it("derives each rule state from the two scores", () => {
    for (const row of sampleRows()) {
      if (row.state === "broken" || row.state === "insufficient") continue;
      const confirmed = row.scores.data.earned >= 6 && row.scores.technical.earned >= 5 && row.scores.data.evidenced >= 8 && row.scores.technical.evidenced >= 10;
      expect(row.state, row.company.ticker).toBe(confirmed ? "setup" : "watch");
    }
    expect(new Set(sampleRows().map((row) => row.state)).size).toBeGreaterThanOrEqual(3);
  });

  it.each(["en", "sk"] as const)("shows scores out of 10 in the kept sample views (%s)", (locale) => {
    const html = renderToStaticMarkup(<><UniverseGlance locale={locale} /><Checklist locale={locale} /><ScannerSample locale={locale} /></>);
    const top = sampleRows()[0]!;
    expect(html).toContain(`${top.scores.data.earned}/10`);
    expect(text(html)).not.toMatch(freeClaims);
    expect(text(html)).toContain(dualWords(locale).technical);
  });
});
