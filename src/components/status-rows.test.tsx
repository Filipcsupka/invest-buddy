import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ScoreResult } from "@/engine";
import { scoredUniverse } from "@/data/scored";
import { getMessages, type Locale } from "@/i18n";
import { StatusLegend } from "./method";
import { ScreenTable } from "./screen-table";
import { toRow } from "./view-model";

async function row(locale: Locale, catalyst: boolean, noData: string[] = []) {
  const { instrument, result } = (await scoredUniverse())[0];
  const changed: ScoreResult = {
    ...result,
    state: "Watch",
    ruleHits: result.ruleHits.map((hit) => ({ ...hit, matched: hit.id === "catalyst" ? catalyst : !noData.includes(hit.id), unknown: noData.includes(hit.id) })),
  };
  return toRow(locale, { instrument, result: changed });
}
const table = (locale: Locale, item: Awaited<ReturnType<typeof row>>) => renderToStaticMarkup(<ScreenTable locale={locale} rows={[item]} columns={["company", "score", "state"]} caption="Screen" disclaimerId="disclaimer" />);

describe("screen rows", () => {
  it.each(["en", "sk"] as const)("shows both scores and separate coverage in %s", async (locale) => {
    const without = table(locale, await row(locale, false));
    const withBonus = table(locale, await row(locale, true));
    expect(without).toContain(locale === "en" ? "Company</span>" : "Firma</span>");
    expect(without).toContain(locale === "en" ? "Technical</span>" : "Technika</span>");
    expect(without).toContain(locale === "en" ? 'aria-label="Data coverage: 10/10"' : 'aria-label="Dostupnosť údajov o firme: 10/10"');
    expect(without).toContain(locale === "en" ? "Company data" : "Údaje o firme");
    expect(without).toContain(locale === "en" ? "Technical score" : "Technické skóre");
    expect(without).toContain("8/10");
    expect(withBonus).toContain("10/10");
    expect(without).not.toContain("/25");
    expect(without).not.toContain('class="col-data"');
  });

  it("uses the derived band and shows missing core data as coverage without a sentence", async () => {
    const item = await row("en", false, ["revenue-acceleration", "earnings"]);
    expect(item.state).toBe("watch");
    expect(item.pointsKnown).toBe(7);
    expect(item.percent).toBe(10);
    const html = table("en", item);
    expect(html).toContain('aria-label="Data coverage: 3/10"');
    expect(html).toContain('class="kit-chip" data-state="watch"');
    expect(html).not.toContain("Evidence is incomplete");
  });
});

describe("methodology", () => {
  it.each(["en", "sk"] as const)("gives the percentage bands in %s", (locale) => {
    const legend = renderToStaticMarkup(<StatusLegend locale={locale} adviceOutput={false} />);
    const m = getMessages(locale);
    expect(legend).toContain(m.status.legendMissing);
    expect(legend).toContain(m.status.ranges.setup);
    expect(legend).toContain(m.status.ranges.watch);
    expect(legend).not.toContain("Buy zone");
  });
});
