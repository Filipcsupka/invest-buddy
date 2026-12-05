import { describe, expect, it } from "vitest";
import samples from "./fixtures/real/source-data-gaps.json";
import { parseEodhdFundamentals } from "./fundamentals";
import { epsFromFact } from "../../data/eps";

describe("stored EODHD source gaps", () => {
  it("retains dated revenue with the income statement currency when the row currency is null", () => {
    const ags = parseEodhdFundamentals(samples["AGS.BR"], "AGS.BR", "2026-12-03");
    expect(ags.rows).toHaveLength(1);
    expect(ags.rows[0]).toMatchObject({ periodEnd: "2025-06-30", filed: "2025-08-27", unit: "EUR", value: 2205500000 });
    const auto = parseEodhdFundamentals(samples["AUTO.LSE"], "AUTO.LSE", "2026-12-03");
    expect(auto.rows).toHaveLength(4);
    expect(auto.rows.at(-1)).toMatchObject({ periodStart: "2026-04-01", periodEnd: "2026-09-30", filed: "2026-11-05", unit: "GBP", value: 313400000 });
    expect(auto.rows.some((row) => row.periodEnd === "2026-03-31")).toBe(false);
    expect(parseEodhdFundamentals(samples["AUTO.LSE"], "AUTO.LSE", "2026-11-04").rows.some((row) => row.periodEnd === "2026-09-30")).toBe(false);
    const absentCurrency = structuredClone(samples["AUTO.LSE"]);
    Reflect.deleteProperty(absentCurrency.Financials.Income_Statement.quarterly["2026-09-30"], "currency_symbol");
    expect(parseEodhdFundamentals(absentCurrency, "AUTO.LSE", "2026-12-03").rows.at(-1)?.unit).toBe("GBP");
  });

  it("keeps explicit row currencies even when the parent statement uses another currency", () => {
    const parsed = parseEodhdFundamentals(samples["STMPA.PA"], "STMPA.PA", "2026-12-03");
    expect(parsed.rows.map((row) => [row.periodEnd, row.unit])).toEqual([["2025-06-30", "EUR"], ["2026-06-30", "USD"]]);
  });

  it("requires a valid statement currency and never substitutes the quote currency", () => {
    for (const currency of [undefined, null, "", "GBX!", 123]) {
      const payload = structuredClone(samples["AUTO.LSE"]);
      Object.assign(payload.Financials.Income_Statement, { currency_symbol: currency });
      expect(parseEodhdFundamentals(payload, "AUTO.LSE", "2026-12-03").rows).toEqual([]);
    }
    const payload = structuredClone(samples["AUTO.LSE"]);
    Object.assign(payload.Financials.Income_Statement.quarterly["2026-09-30"], { currency_symbol: "invalid" });
    expect(parseEodhdFundamentals(payload, "AUTO.LSE", "2026-12-03").rows.some((row) => row.periodEnd === "2026-09-30")).toBe(false);
  });

  it("does not replace period-end placeholders with inferred publication dates", () => {
    const parsed = parseEodhdFundamentals(samples["ACS.MC"], "ACS.MC", "2026-12-03");
    expect(parsed.rows.map((row) => row.periodEnd)).toEqual(["2026-09-30"]);
    expect(parsed.rows[0].filed).toBe("2026-11-12");
  });

  it("retains unknown EPS surprise for a missing estimate or a zero estimate", () => {
    for (const ticker of ["RHLD.US", "XMTR.US"] as const) {
      const quarter = parseEodhdFundamentals(samples[ticker], ticker, "2026-12-03").earnings.at(-1)!;
      expect(quarter.surprisePct).toBeNull();
      expect(quarter.estimatedEps).toBe(ticker === "RHLD.US" ? null : 0);
      expect(epsFromFact({ asOf: quarter.reportedDate!, value: { ...quarter, surprisePercent: quarter.surprisePct, source: "eodhd" } }, null, "2026-12-03")?.value).toBeNull();
    }
  });
});
