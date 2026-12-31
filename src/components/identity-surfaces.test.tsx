import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ScreenRow } from "./view-model";
import { ScreenTable } from "./screen-table";
import { StocksOverview } from "./dashboard/stocks-overview";

const identity = { ticker: "NVDA", eodhdCode: "NVDA", name: "NVIDIA Corporation", country: "USA", exchange: "US", currency: "USD", isin: "US67066G1040" };
const row = { ticker: "NVDA", name: "NVIDIA Corporation", identity, sector: "Technology", state: "watch", stateLabel: "Watching", date: "2026-10-09", dateLabel: "9 Oct 2026", percent: 64, percentLabel: "64%", reasons: [], pointsKnown: 20, coreTotal: 20, bonusLabel: "", position: 3 } as unknown as ScreenRow;

describe("identity on compact stock surfaces", () => {
  it("shows the identity in the screen table", () => {
    const html = renderToStaticMarkup(<ScreenTable locale="en" rows={[row]} columns={["company", "score"]} caption="Screen" disclaimerId="screen-disclaimer" />);
    expect(html).toContain("NVDA · NVIDIA Corporation · US · USD · ISIN US67066G1040");
  });

  it("shows the identity in the dashboard strip and tiles", () => {
    const html = renderToStaticMarkup(<StocksOverview locale="en" rows={[row]} moved={[{ ticker: "NVDA", from: "wait", to: "watch", asOf: row.date }]} session={row.date} />);
    expect(html).toContain("NVDA · NVIDIA Corporation · US · USD · ISIN US67066G1040");
    expect(html).toContain('class="kit-strip-ticker">NVDA</span>');
    expect(html).toContain('href="/en/company/NVDA"');
  });
});
