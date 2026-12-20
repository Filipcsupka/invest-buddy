import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

const db = process.env.TEST_DATABASE_URL ? new pg.Client({ connectionString: process.env.TEST_DATABASE_URL }) : new PGlite();
const query = (db.query as (sql: string, params?: unknown[]) => Promise<unknown>).bind(db);
let queryCount = 0;
vi.mock("../db/pool", () => ({ getPool: () => ({ query: (sql: string, params?: unknown[]) => { queryCount++; return query(sql, params); } }) }));
import { latestScores } from "./store";

const COUNT = 540;
const BUDGET = { durationMs: 500, queries: 2, payloadBytes: 2_000_000 };

beforeAll(async () => {
  if (db instanceof PGlite) {
    for (const file of readdirSync(join(process.cwd(), "migrations")).filter((name) => name.endsWith(".sql")).sort()) {
      await db.exec(readFileSync(join(process.cwd(), "migrations", file), "utf8"));
    }
  } else {
    await db.connect();
    await db.query("BEGIN");
  }
  const tickers = Array.from({ length: COUNT }, (_, index) => `PF${String(index).padStart(3, "0")}`);
  const bars = Array.from({ length: 64 }, (_, index) => ({ date: `2026-10-${String(index % 28 + 1).padStart(2, "0")}`, close: 100 + index }));
  const audit = JSON.stringify({ scanRunId: "perf", state: "Watch", total: 7, inputs: { bars }, ruleHits: [{ id: "rule", matched: true }] });
  await query(`INSERT INTO instruments (ticker,name,sector,tier,source) VALUES ${tickers.map((ticker) => `('${ticker}','Performance ${ticker}','Technology',1,'guide')`).join(",")}`);
  await query(`INSERT INTO universe_membership (ticker,list,tier,valid_from,reason,criteria_version,added_by) VALUES ${tickers.map((ticker) => `('${ticker}','core',1,'2026-01-01','test','v1','test')`).join(",")}`);
  await query(`INSERT INTO score_results (ticker,as_of,technical,fundamentals,macro,total,state,audit) VALUES ${tickers.map((ticker) => `('${ticker}','2026-10-28',1,1,1,7,'Watch',$1)`).join(",")}`, [audit]);
});

afterAll(async () => {
  if (db instanceof PGlite) await db.close();
  else { await db.query("ROLLBACK"); await db.end(); }
});

it("keeps the 540-score listing loader within its SQL, duration and payload budgets", async () => {
  queryCount = 0;
  const start = performance.now();
  const result = await latestScores();
  const durationMs = performance.now() - start;
  const payloadBytes = Buffer.byteLength(JSON.stringify(result));
  expect(result.rows.filter((row) => row.instrument.ticker.startsWith("PF"))).toHaveLength(COUNT);
  expect(queryCount).toBeLessThanOrEqual(BUDGET.queries);
  expect(durationMs).toBeLessThanOrEqual(BUDGET.durationMs);
  expect(payloadBytes).toBeLessThanOrEqual(BUDGET.payloadBytes);
});
