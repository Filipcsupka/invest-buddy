import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { exchangeDisplay, matchBrokerPosition, resolveInstrumentIdentities } from "./instrument-identities";
import { latestBaseline, saveBaseline } from "./portfolio-baseline";

describe("instrument identities", () => {
  it("resolves listings and applies the broker identity migration on a fresh database", async () => {
    const db = new PGlite();
    try {
      const directory = join(process.cwd(), "migrations");
      for (const file of readdirSync(directory).filter((name) => name.endsWith(".sql")).sort()) await db.exec(readFileSync(join(directory, file), "utf8"));
      const columns = await db.query<{ column_name: string }>("SELECT column_name FROM information_schema.columns WHERE table_name='portfolio_baseline' AND column_name='broker_identities'");
      expect(columns.rows).toHaveLength(1);
      await db.query("INSERT INTO instruments(ticker,name,sector,tier,source) VALUES ('SAN.PA','Sanofi','Healthcare',NULL,'discovery'),('ABC.LS','Lisbon Co','Other',NULL,'discovery'),('WEIR.LSE','Weir','Other',NULL,'discovery'),('ET','Energy Transfer','Energy',NULL,'discovery') ON CONFLICT (ticker) DO NOTHING");
      await db.query("INSERT INTO symbols(vendor_symbol,code,exchange,name,isin,currency,country,first_seen,last_seen) VALUES ('SAN.PA','SAN','PA','Sanofi SA','FR0000120578','EUR','France',CURRENT_DATE,CURRENT_DATE),('ABC.LS','ABC','LS','Lisbon Co','PT0000000001','EUR','Portugal',CURRENT_DATE,CURRENT_DATE),('WEIR.LSE','WEIR','LSE','Weir Group PLC','GB0009465807','GBX','UK',CURRENT_DATE,CURRENT_DATE),('ET.US','ET','US','Energy Transfer LP',NULL,'USD','USA',CURRENT_DATE,CURRENT_DATE),('NVDA.US','NVDA','US','NVIDIA Corporation','US67066G1040','USD','USA',CURRENT_DATE,CURRENT_DATE) ON CONFLICT (vendor_symbol) DO NOTHING");
      const pool = { query: (sql: string, params?: unknown[]) => db.query(sql, params) } as unknown as pg.Pool;
      const identities = await resolveInstrumentIdentities(pool, ["SAN.PA", "ABC.LS", "WEIR.LSE", "ET", "NVDA"]);
      expect(identities["SAN.PA"]).toMatchObject({ ticker: "SAN.PA", eodhdCode: "SAN", name: "Sanofi SA", exchange: "Euronext Paris", currency: "EUR", isin: "FR0000120578" });
      expect(identities["SAN.PA"].brokerSymbol).toBeUndefined();
      expect(identities["ABC.LS"].exchange).toBe("Euronext Lisbon");
      expect(identities["WEIR.LSE"].exchange).toBe("London Exchange");
      expect(identities["ET"]).toMatchObject({ exchange: "US", isin: null });
      expect(identities["NVDA"]).toMatchObject({ exchange: "US", isin: "US67066G1040" });
      expect(exchangeDisplay("US", "NASDAQ")).toBe("NASDAQ");
      expect(await matchBrokerPosition(pool, "FR0000120578", "SAN1")).toBe("SAN.PA");
      await saveBaseline(pool, { asOf: "2026-12-02", source: "flex", currency: "EUR", cashEur: 10, positions: [{ symbol: "SAN.PA", quantity: 1, valueEur: 100 }], brokerIdentities: [{ symbol: "SAN.PA", brokerSymbol: "SAN1", conid: "12345", listingExchange: "SBF", isin: "FR0000120578" }] });
      expect((await latestBaseline(pool, "2026-12-02"))?.brokerIdentities).toEqual([{ symbol: "SAN.PA", brokerSymbol: "SAN1", conid: "12345", listingExchange: "SBF", isin: "FR0000120578" }]);
    } finally { await db.close(); }
  });
});
