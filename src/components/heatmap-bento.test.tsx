import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeatmapBento, priceTone } from "./heatmap-bento";
import { aggregateSectors, summarizeHeatmap, type HeatInput } from "@/heatmap/aggregate";

const row = (ticker: string, sector: string, change: number | null): HeatInput => ({
  instrument: { ticker, name: ticker, sector },
  result: { state: "Watch", ruleHits: [], inputs: { bars: change === null ? [] : Array.from({ length: 22 }, (_, i) => ({ close: i === 21 ? 100 + change : 100 })) } },
});

describe("HeatmapBento", () => {
  it("links all four tiles to sector cards and shows exact breadth and coverage", () => {
    const rows = [row("A", "Technology", 4), row("B", "Technology", null), row("C", "Energy", -2)];
    const markup = renderToStaticMarkup(<HeatmapBento locale="en" metric="1m" summary={summarizeHeatmap(aggregateSectors(rows, "1m"), rows)} />);
    expect(markup.match(/href="#sector-/g)).toHaveLength(4);
    expect(markup).toContain("1 up · 1 down · 0 flat");
    expect(markup).toContain("1 without data");
    expect(markup).toContain("2</span><span class=");
  });
  it("uses Slovak copy and known rule counts", () => {
    const rows = [row("A", "Technology", null)];
    rows[0].result.ruleHits = [{ id: "a", label: "", points: 1, matched: true, detail: "" }, { id: "b", label: "", points: 1, matched: false, detail: "" }];
    const markup = renderToStaticMarkup(<HeatmapBento locale="sk" metric="rules" summary={summarizeHeatmap(aggregateSectors(rows, "rules"), rows)} />);
    expect(markup).toContain("Splnené: 1 z 2 pravidiel s údajmi");
    expect(markup).toContain("0 bez údajov");
  });
  it("keeps the signed decimal average in both locales", () => {
    const rows = [row("A", "Technology", 0.4)];
    const summary = summarizeHeatmap(aggregateSectors(rows, "1m"), rows);
    expect(renderToStaticMarkup(<HeatmapBento locale="en" metric="1m" summary={summary} />)).toContain("+<span data-motion=\"run\" class=\"kit-count\"");
    expect(renderToStaticMarkup(<HeatmapBento locale="en" metric="1m" summary={summary} />)).toContain(".4%");
    expect(renderToStaticMarkup(<HeatmapBento locale="sk" metric="1m" summary={summary} />)).toContain(",4%");
  });
  it("uses the price step of each name in the distribution", () => {
    const rows = [row("A", "Technology", -37), row("B", "Technology", -4), row("C", "Technology", -20), row("D", "Technology", 1), row("E", "Technology", 40)];
    const markup = renderToStaticMarkup(<HeatmapBento locale="en" metric="1m" summary={summarizeHeatmap(aggregateSectors(rows, "1m"), rows)} />);
    for (const value of [-37, -4, -20, 1, 40]) expect(markup).toContain(`class="${priceTone("1m", value)}"`);
    expect(new Set([-37, -4, -20, 1, 40].map((value) => priceTone("1m", value))).size).toBe(5);
    expect(priceTone("1m", 0.4)).not.toBe(priceTone("1m", -4));
    expect(priceTone("3m", -60)).toBe(priceTone("1m", -37));
    expect(priceTone("3m", -37)).toBe(priceTone("1m", -20));
  });
});
