import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { readListingFacts, sectorGroupsFor } from "./shortlist-sectors";

describe("readListingFacts", () => {
  it("reads one batch with an asOf-bounded vendor classification and maps rows by ticker", async () => {
    const calls: { sql: string; params: unknown[] }[] = [];
    const db = { query: async (sql: string, params: unknown[]) => {
      calls.push({ sql, params });
      return { rows: [{ ticker: "CHIP", instrument_sector: "Unclassified", vendor_sector: "Technology", vendor_industry: "Semiconductors", currency: "USD" }] };
    } } as never;
    const facts = await readListingFacts(db, ["chip", "CHIP", "bank"], "2026-11-10");
    expect(calls).toHaveLength(1);
    expect(calls[0].params).toEqual([["BANK", "CHIP"], "2026-11-10"]);
    expect(calls[0].sql).toContain("sector_observed_on<=$2::date");
    expect(calls[0].sql).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/i);
    expect(facts.get("CHIP")).toEqual({ ticker: "CHIP", instrumentSector: "Unclassified", vendorSector: "Technology", vendorIndustry: "Semiconductors", currency: "USD" });
  });

  it("skips the query for no tickers", async () => {
    const db = { query: async () => { throw new Error("no query expected"); } } as never;
    expect((await readListingFacts(db, [], "2026-11-10")).size).toBe(0);
  });

  it("uses symbol indexes and reads 540 listings within two seconds", async () => {
    const db = new PGlite();
    try {
      await db.exec(`CREATE TABLE instruments (ticker text PRIMARY KEY, sector text NOT NULL);
        CREATE TABLE instrument_ids (ticker text NOT NULL, vendor_symbols jsonb NOT NULL, valid_from date NOT NULL, valid_to date);
        CREATE TABLE symbols (vendor_symbol text PRIMARY KEY, code text NOT NULL, exchange text NOT NULL, sector text, industry text, currency text, sector_observed_on date, CHECK (vendor_symbol=code||'.'||exchange));
        INSERT INTO instruments (ticker,sector) SELECT 'WL'||g,'Technology' FROM generate_series(1,540) g;
        INSERT INTO symbols (vendor_symbol,code,exchange,sector,currency,sector_observed_on) SELECT 'WL'||g||'.US','WL'||g,'US','Technology','USD','2026-11-01' FROM generate_series(1,540) g;
        ANALYZE symbols`);
      const tickers = Array.from({ length: 540 }, (_, index) => `WL${index + 1}`);
      let sql = "";
      const capture = { query: async (text: string, params: unknown[]) => {
        sql = text;
        return db.query(text, params);
      } } as never;
      const start = performance.now();
      const facts = await readListingFacts(capture, tickers, "2026-12-01");
      const elapsed = performance.now() - start;
      const plan = (await db.query<{ "QUERY PLAN": string }>(`EXPLAIN (FORMAT TEXT) ${sql}`, [tickers, "2026-12-01"])).rows.map((row) => row["QUERY PLAN"]).join("\n");
      console.log(`readListingFacts 540 rows: ${elapsed.toFixed(1)} ms`);
      console.log(plan.split("\n").filter((line) => line.includes("symbols_pkey")).map((line) => line.trim()).join("; "));
      expect(facts.size).toBe(540);
      expect(facts.get("WL540")?.vendorSector).toBe("Technology");
      expect(elapsed).toBeLessThan(2000);
      expect(plan).toMatch(/Index Scan using symbols_pkey/);
      expect(plan).not.toMatch(/Seq Scan on symbols/);
    } finally {
      await db.close();
    }
  });
});

describe("sectorGroupsFor", () => {
  it("resolves each ticker and falls back to the listing sector, then Unknown", () => {
    const facts = new Map([["CHIP", { instrumentSector: "Unclassified", vendorSector: "Technology", vendorIndustry: null }]]);
    const groups = sectorGroupsFor(["CHIP", "BIO", "NONE"], facts, (ticker) => ticker === "BIO" ? "Biotech" : null);
    expect(Object.fromEntries(groups)).toEqual({
      CHIP: { group: "Technology", source: "vendor-sector" },
      BIO: { group: "Healthcare", source: "instrument" },
      NONE: { group: "Unknown", source: "none" },
    });
  });
});
