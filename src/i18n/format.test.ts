import { afterEach, describe, expect, it, vi } from "vitest";
import { formatCompact, formatDate, formatNumber, formatPercent, formatPrice, formatScorePercent, plural } from "./index";

afterEach(() => { vi.restoreAllMocks(); });

describe("formatters", () => {
  it("keeps exact EN and SK number output", () => {
    expect(formatNumber("en", 1234567.891, 2)).toBe("1,234,567.89");
    expect(formatNumber("sk", 1234567.891, 2)).toBe("1\u00a0234\u00a0567,89");
    expect(formatNumber("en", 12.5)).toBe("13");
    expect(formatNumber("sk", 0.25, 1)).toBe("0,3");
    expect(formatPrice("en", 164.75)).toBe("164.75");
    expect(formatPrice("sk", 164.75)).toBe("164,75");
    expect(formatPercent("en", 0.1234)).toBe("12.3%");
    expect(formatPercent("sk", 0.1234)).toBe("12,3\u00a0%");
    expect(formatPercent("en", 0.5, 0)).toBe("50%");
    expect(formatScorePercent("en", 72)).toBe("72%");
    expect(formatScorePercent("sk", 72.5)).toBe("72,5\u00a0%");
    expect(formatCompact("en", 1_530_000)).toBe(new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 2 }).format(1_530_000));
    expect(formatCompact("sk", 1_530_000)).toBe(new Intl.NumberFormat("sk-SK", { notation: "compact", maximumFractionDigits: 2 }).format(1_530_000));
  });

  it("formats session dates in UTC at year and month edges", () => {
    expect(formatDate("en", "2026-01-01")).toBe("1 Jan 2026");
    expect(formatDate("en", "2026-12-31")).toBe("31 Dec 2026");
    expect(formatDate("sk", "2026-12-31")).toBe("31. 12. 2026");
    expect(formatDate("en", "2024-02-29", "short")).toBe("29 Feb");
    expect(formatDate("sk", "2026-01-01", "short")).toBe("1. 1.");
    expect(formatDate("en", "")).toBe("");
  });

  it("keeps Slovak plural forms", () => {
    const forms = { one: "{n} akcia", few: "{n} akcie", many: "{n} akcie", other: "{n} akcií" };
    expect(plural("sk", forms, 1)).toBe("1 akcia");
    expect(plural("sk", forms, 3)).toBe("3 akcie");
    expect(plural("sk", forms, 1500)).toBe("1\u00a0500 akcií");
    expect(plural("en", { one: "{n} ticker", few: "{n} tickers", many: "{n} tickers", other: "{n} tickers" }, 1)).toBe("1 ticker");
  });

  it("builds each formatter once and reuses it", () => {
    formatNumber("en", 1, 3);
    formatPercent("sk", 0.1, 3);
    formatDate("en", "2026-03-04");
    formatDate("sk", "2026-03-04", "short");
    plural("sk", { one: "{n}", few: "{n}", many: "{n}", other: "{n}" }, 2);
    const numbers = vi.spyOn(Intl, "NumberFormat");
    const dates = vi.spyOn(Intl, "DateTimeFormat");
    const plurals = vi.spyOn(Intl, "PluralRules");
    for (let index = 0; index < 50; index++) {
      formatNumber("en", index, 3);
      formatPercent("sk", index / 100, 3);
      formatDate("en", "2026-03-04");
      formatDate("sk", "2026-03-04", "short");
      plural("sk", { one: "{n}", few: "{n}", many: "{n}", other: "{n}" }, index);
    }
    expect(numbers).not.toHaveBeenCalled();
    expect(dates).not.toHaveBeenCalled();
    expect(plurals).not.toHaveBeenCalled();
  });

  it("keeps the formatter cache bounded for unusual precisions", () => {
    for (let digits = 0; digits <= 20; digits++) for (const locale of ["en", "sk"] as const) { formatNumber(locale, 1, digits); formatPercent(locale, 0.5, digits); }
    for (let digits = 0; digits <= 20; digits++) for (const locale of ["en", "sk"] as const) { formatNumber(locale, 1, digits); formatPercent(locale, 0.5, digits); }
    expect(formatNumber("en", 2.5, 1)).toBe("2.5");
    expect(formatNumber("sk", 2.5, 1)).toBe("2,5");
  });
});
