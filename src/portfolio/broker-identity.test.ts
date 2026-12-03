import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseFlexStatement } from "./flex";
import { toEurPortfolio } from "./eur";

const xml = readFileSync(new URL("./fixtures/flex-live.xml", import.meta.url), "utf8");

describe("Flex broker identity", () => {
  it("keeps the broker symbol and available contract identifiers", () => {
    const enriched = xml.replace('symbol="AAAA"', 'symbol="SAN1" isin="FR0000120578" conid="12345" listingExchange="SBF"');
    const position = toEurPortfolio(parseFlexStatement(enriched)).brokerIdentities.find((item) => item.symbol === "SAN1");
    expect(position).toEqual({ symbol: "SAN1", brokerSymbol: "SAN1", conid: "12345", listingExchange: "SBF", isin: "FR0000120578" });
  });

  it("keeps the broker symbol when optional Flex fields are absent", () => {
    expect(toEurPortfolio(parseFlexStatement(xml)).brokerIdentities).toContainEqual({ symbol: "AAAA", brokerSymbol: "AAAA" });
  });
});
