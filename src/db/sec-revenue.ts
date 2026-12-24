import type pg from "pg";
import { REVENUE_CONCEPTS } from "@/engine/revenue-concepts";
import { getPool } from "./pool";

type Query = Pick<pg.Pool, "query">;

export async function latestAnnualRevenues(tickers: readonly string[], db: Query | null = getPool()): Promise<Map<string, number>> {
  if (!db || !tickers.length) return new Map();
  const result = await db.query<{ ticker: string; revenue: string }>(`SELECT DISTINCT ON (f.ticker) f.ticker,f.value::text AS revenue
    FROM fundamentals_pit f JOIN data_sources s ON s.id=f.source_id
    WHERE f.source_id='sec' AND s.display_allowed AND f.ticker=ANY($1::text[]) AND f.taxonomy='us-gaap' AND f.unit='USD'
      AND f.concept=ANY($2::text[]) AND f.form='10-K' AND f.fp='FY' AND f.value>0
      AND f.period_start IS NOT NULL AND f.period_end-f.period_start BETWEEN 350 AND 380
    ORDER BY f.ticker,f.period_end DESC,f.filed DESC,array_position($2::text[],f.concept),f.id DESC`, [tickers, REVENUE_CONCEPTS]);
  return new Map(result.rows.map((row) => [row.ticker, Number(row.revenue)]));
}
