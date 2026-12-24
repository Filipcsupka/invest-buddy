import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InstrumentIdentityLine } from "./instrument-identity";

const san = { ticker: "SAN.PA", eodhdCode: "SAN", name: "Sanofi SA", country: "France", exchange: "Euronext Paris", currency: "EUR", isin: "FR0000120578" };

describe("instrument identity line", () => {
  it("shows the broker search key without inventing a broker symbol", () => {
    const html = renderToStaticMarkup(<InstrumentIdentityLine identity={san} locale="en" />);
    expect(html).toContain("SAN.PA · Sanofi SA · Euronext Paris · EUR · ISIN FR0000120578");
    expect(html).toContain("Copy ISIN");
    expect(html).toContain("Search your broker by ISIN");
    expect(html).not.toContain("IBKR:");
  });

  it("marks an unavailable ISIN", () => {
    const html = renderToStaticMarkup(<InstrumentIdentityLine identity={{ ...san, ticker: "ET", isin: null }} locale="sk" />);
    expect(html).toContain("ISIN nie je k dispozícii");
    expect(html).not.toContain("Kopírovať ISIN");
    expect(html).not.toContain("U brokera vyhľadávajte podľa ISIN");
  });
});
