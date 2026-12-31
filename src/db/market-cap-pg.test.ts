import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { latestMarketCaps, saveMarketCap } from "./market-cap";

let db: PGlite;
let pool: Pick<pg.Pool, "query">;
const queries: string[] = [];

beforeAll(async () => {
  db = new PGlite();
  const migration = readFileSync("migrations/120_markets_views.sql", "utf8");
  await db.exec("CREATE TABLE data_sources (id text PRIMARY KEY); INSERT INTO data_sources VALUES ('eodhd');");
  await db.exec(migration.slice(migration.indexOf("CREATE TABLE market_cap_weekly"), migration.indexOf("CREATE INDEX IF NOT EXISTS market_cap_refresh_ticker")));
  pool = { query: (sql: string, params?: unknown[]) => { queries.push(sql); return db.query(sql, params); } } as unknown as Pick<pg.Pool, "query">;
  await saveMarketCap(pool, { ticker: "AAPL", vendorSymbol: "AAPL.US" }, [{ date: "2026-10-23", value: 4e12 }, { date: "2026-10-30", value: 5e12 }]);
  await saveMarketCap(pool, { ticker: "META", vendorSymbol: "FB.US" }, [{ date: "2026-09-25", value: 1e12 }]);
  await saveMarketCap(pool, { ticker: "META", vendorSymbol: "META.US" }, [{ date: "2026-10-30", value: 2e12 }]);
  await saveMarketCap(pool, { ticker: "NVDA", vendorSymbol: "NVDA.US" }, [{ date: "2026-10-30", value: 3e12 }]);
  await saveMarketCap(pool, { ticker: "NEW", vendorSymbol: "NEW.US" }, []);
}, 60_000);
afterAll(() => db.close());

it("reads the newest stored value of each requested ticker in one query", async () => {
  queries.length = 0;
  expect(await latestMarketCaps(["AAPL", "META", "NEW", "NONE"], pool)).toEqual(new Map([["AAPL", 5e12], ["META", 2e12]]));
  expect(queries).toHaveLength(1);
});
