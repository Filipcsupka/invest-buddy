import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { latestAnnualRevenues } from "./sec-revenue";

let db: PGlite;
let pool: Pick<pg.Pool, "query">;
const queries: string[] = [];

type Fact = { ticker: string; concept?: string; start: string | null; end: string; form?: string; fp?: string; filed: string; accession: string; value: number; source?: string; unit?: string };
const fact = (row: Fact) => db.query(`INSERT INTO fundamentals_pit (ticker,taxonomy,concept,unit,period_start,period_end,fy,fp,form,filed,accession,value,source_id)
  VALUES ($1,'us-gaap',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [row.ticker, row.concept ?? "Revenues", row.unit ?? "USD", row.start, row.end, Number(row.end.slice(0, 4)), row.fp ?? "FY", row.form ?? "10-K", row.filed, row.accession, row.value, row.source ?? "sec"]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE TABLE instruments (ticker text PRIMARY KEY);
    CREATE TABLE data_sources (id text PRIMARY KEY, display_allowed boolean NOT NULL DEFAULT false);
    INSERT INTO data_sources VALUES ('sec',true),('eodhd',false);
    INSERT INTO instruments VALUES ('AAA'),('BBB'),('CCC'),('DDD'),('EEE'),('FFF');`);
  const table = readFileSync("migrations/034_fundamentals_pit.sql", "utf8");
  await db.exec(table.slice(table.indexOf("CREATE TABLE fundamentals_pit"), table.indexOf("CREATE INDEX fundamentals_pit_as_of_idx")));
  const source = readFileSync("migrations/098_eodhd_fundamentals.sql", "utf8");
  await db.exec(source.slice(source.indexOf("ALTER TABLE fundamentals_pit"), source.indexOf("CREATE TABLE IF NOT EXISTS eodhd_fundamentals_refresh")));
  pool = { query: (sql: string, params?: unknown[]) => { queries.push(sql); return db.query(sql, params); } } as unknown as Pick<pg.Pool, "query">;
  await fact({ ticker: "AAA", start: "2024-01-01", end: "2024-12-31", filed: "2025-02-10", accession: "a-2024", value: 100 });
  await fact({ ticker: "AAA", start: "2024-01-01", end: "2024-12-31", filed: "2026-02-10", accession: "a-2025", value: 110 });
  await fact({ ticker: "AAA", start: "2025-01-01", end: "2025-12-31", filed: "2026-02-10", accession: "a-2025", value: 150 });
  await fact({ ticker: "AAA", start: "2026-01-01", end: "2026-03-31", form: "10-Q", fp: "Q1", filed: "2026-05-01", accession: "a-q1", value: 40 });
  await fact({ ticker: "BBB", concept: "Revenues", start: "2017-01-01", end: "2017-12-31", filed: "2018-02-10", accession: "b-2017", value: 900 });
  await fact({ ticker: "BBB", concept: "RevenueFromContractWithCustomerExcludingAssessedTax", start: "2025-01-01", end: "2025-12-31", filed: "2026-02-10", accession: "b-2025", value: 300 });
  await fact({ ticker: "BBB", concept: "SalesRevenueNet", start: "2025-01-01", end: "2025-12-31", filed: "2026-02-10", accession: "b-2025", value: 290 });
  await fact({ ticker: "CCC", start: "2025-01-01", end: "2025-12-31", form: "EODHD", filed: "2026-02-10", accession: "c-vendor", value: 700, source: "eodhd" });
  await fact({ ticker: "DDD", start: "2025-10-01", end: "2025-12-31", filed: "2026-02-10", accession: "d-2025", value: 60 });
  await fact({ ticker: "DDD", start: null, end: "2025-12-31", filed: "2026-02-10", accession: "d-2025", value: 61 });
  await fact({ ticker: "DDD", start: "2025-01-01", end: "2025-12-31", filed: "2026-02-10", accession: "d-2025", value: 62, unit: "EUR" });
  await fact({ ticker: "FFF", start: "2025-01-01", end: "2025-12-31", filed: "2026-02-10", accession: "f-2025", value: 500 });
}, 60_000);
afterAll(() => db.close());

it("reads the latest annual SEC revenue of each requested ticker in one query", async () => {
  queries.length = 0;
  expect(await latestAnnualRevenues(["AAA", "BBB", "CCC", "DDD", "EEE", "NONE"], pool)).toEqual(new Map([["AAA", 150], ["BBB", 300]]));
  expect(queries).toHaveLength(1);
});

it("takes the latest filing of the latest annual period from annual forms and their amendments", async () => {
  await db.exec("INSERT INTO instruments VALUES ('RST'),('RSTF'),('FRN'),('CAN'),('SEMI')");
  const year = { start: "2025-01-01", end: "2025-12-31" };
  await fact({ ticker: "RST", ...year, filed: "2026-02-10", accession: "r-2025", value: 100 });
  await fact({ ticker: "RST", ...year, form: "10-K/A", filed: "2026-06-10", accession: "r-2025a", value: 160 });
  await fact({ ticker: "RST", start: "2024-01-01", end: "2024-12-31", form: "10-K/A", filed: "2026-07-10", accession: "r-2024a", value: 90 });
  await fact({ ticker: "FRN", ...year, form: "20-F", filed: "2026-03-10", accession: "n-2025", value: 250 });
  await fact({ ticker: "FRN", ...year, form: "6-K", filed: "2026-08-10", accession: "n-6k", value: 999 });
  await fact({ ticker: "RSTF", ...year, form: "20-F", filed: "2026-03-10", accession: "rf-2025", value: 270 });
  await fact({ ticker: "RSTF", ...year, form: "20-F/A", filed: "2026-05-10", accession: "rf-2025a", value: 260 });
  await fact({ ticker: "CAN", ...year, form: "40-F", filed: "2026-03-10", accession: "ca-2025", value: 310 });
  await fact({ ticker: "CAN", ...year, form: "40-F/A", filed: "2026-04-10", accession: "ca-2025a", value: 300 });
  await fact({ ticker: "SEMI", start: "2025-07-01", end: "2025-12-31", form: "20-F", filed: "2026-03-10", accession: "s-half", value: 130 });
  await fact({ ticker: "SEMI", ...year, form: "20-F", filed: "2026-03-10", accession: "s-2025", value: 260, unit: "EUR" });
  const tickers = ["RST", "RSTF", "FRN", "CAN", "SEMI"];
  expect(await latestAnnualRevenues(tickers, pool)).toEqual(new Map([["CAN", 300], ["FRN", 250], ["RST", 160], ["RSTF", 260]]));
  await db.exec("UPDATE data_sources SET display_allowed=false WHERE id='sec'");
  try {
    expect(await latestAnnualRevenues(tickers, pool)).toEqual(new Map());
  } finally {
    await db.exec("UPDATE data_sources SET display_allowed=true WHERE id='sec'");
  }
});

it("returns nothing without tickers or a database", async () => {
  queries.length = 0;
  expect(await latestAnnualRevenues([], pool)).toEqual(new Map());
  expect(await latestAnnualRevenues(["AAA"], null)).toEqual(new Map());
  expect(queries).toHaveLength(0);
});

it("returns nothing while the SEC source is not cleared for display", async () => {
  await db.exec("UPDATE data_sources SET display_allowed=false WHERE id='sec'");
  try {
    expect(await latestAnnualRevenues(["AAA", "BBB", "FFF"], pool)).toEqual(new Map());
  } finally {
    await db.exec("UPDATE data_sources SET display_allowed=true WHERE id='sec'");
  }
});
