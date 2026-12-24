import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import { decisionWords } from "@/i18n/ticker-decision";
import { VERDICT_STATE, VerdictStates } from "./method";

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\u00a0/g, " ").replace(/\s+/g, " ");
const actionWords = /\b(buy|hold|thesis broken|kúpiť|držať|téza porušená)\b/i;

describe.each(["en", "sk"] as const)("verdict to rule-state table (%s)", (locale) => {
  const html = renderToStaticMarkup(<VerdictStates locale={locale} />);

  it("pairs every verdict with its rule state", () => {
    const rows = [...html.matchAll(/<tr data-verdict="([^"]+)" data-state="([^"]+)">([\s\S]*?)<\/tr>/g)];
    expect(rows.map((row) => [row[1], row[2]])).toEqual(Object.entries(VERDICT_STATE));
    for (const [, verdict, state, body] of rows) {
      expect(text(body!)).toContain(decisionWords(locale).verdict[verdict as keyof typeof VERDICT_STATE]);
      expect(text(body!)).toContain(messages[locale].status.labels[state as keyof typeof messages.en.status.labels]);
    }
  });

  it("keeps verdict words inside the verdict column", () => {
    const outside = html.replace(/<th scope="row">[\s\S]*?<\/th>/g, " ");
    expect(text(outside)).not.toMatch(actionWords);
  });

  it("says that Not now has no verdict", () => {
    expect(text(html)).toContain(messages[locale].status.labels.ignore);
    expect(Object.values(VERDICT_STATE)).not.toContain("ignore");
  });
});

describe("methodology copy", () => {
  it.each(["en", "sk"] as const)("describes the drawdown path and the bands in rule-state words (%s)", (locale) => {
    const m = messages[locale];
    const copy = [m.methodology.drawdownTitle, m.methodology.drawdownBody, ...m.methodology.drawdownPoints, m.methodology.drawdownPortfolio, ...m.methodology.readLines, m.methodology.decisionTitle, m.methodology.decisionBody, ...m.methodology.decisionPoints, ...m.methodology.headlinePoints, m.methodology.drawdownSources, m.methodology.historyBody, m.methodology.limitsBody, m.methodology.workedBody, m.methodology.workedCap, m.status.legendMissing, ...Object.values(m.methodology.verdictMap.when), m.methodology.verdictMap.lede, m.methodology.verdictMap.notNow].join(" ");
    expect(copy).not.toMatch(actionWords);
    expect(copy).not.toMatch(/\b(Setup|Ignore|Insufficient data)\b/);
    expect(m.methodology.drawdownBody).toContain(m.status.labels.setup);
    expect(m.methodology.drawdownPortfolio).toContain(m.status.labels.broken);
  });
});
