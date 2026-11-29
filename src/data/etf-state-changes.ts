import { cache } from "react";
import type pg from "pg";
import { getPool } from "../db/pool";
import { etfTopRatedKeys } from "../db/etf-catalog";
import { etfBand, type EtfBand } from "../engine/etf-bands";
import { ETF_RULES_VERSION } from "../engine/etf-score-config";
import { CACHE_TAGS, webCached } from "./web-cache";

export const ETF_CHANGE_TOP = 50;

export interface EtfBandChangeRow { listingKey: string; name: string; mnemonic: string | null; from: EtfBand; to: EtfBand; asOf: string }
export interface EtfBandChanges { asOf: string | null; comparable: boolean; changes: EtfBandChangeRow[] }

type Query = Pick<pg.Pool, "query">;
type Snapshot = { listingKey: string; name: string; mnemonic: string | null; asOf: string; state: string; earned: number | string; evidencedMax: number | string };

const NONE: EtfBandChanges = { asOf: null, comparable: false, changes: [] };

function band(row: Snapshot): EtfBand | null {
  const earned = Number(row.earned), points = Number(row.evidencedMax);
  if (row.state !== "rated" || !Number.isFinite(earned) || !(points > 0)) return null;
  return etfBand(Math.round(earned / points * 100), points).band;
}

export function diffEtfBands(rows: readonly Snapshot[], top: readonly string[], [latest, previous]: readonly [string, string]): EtfBandChanges {
  const at = (date: string) => new Map(rows.filter((row) => row.asOf === date).map((row) => [row.listingKey, row] as const));
  const [now, before] = [at(latest), at(previous)];
  const changes = top.flatMap((key) => {
    const current = now.get(key), earlier = before.get(key);
    const [to, from] = [current && band(current), earlier && band(earlier)];
    return current && to && from && from !== to ? [{ listingKey: key, name: current.name, mnemonic: current.mnemonic, from, to, asOf: latest }] : [];
  });
  return { asOf: latest, comparable: true, changes };
}

export async function readEtfBandChanges(db: Query, asOf: string, top = ETF_CHANGE_TOP): Promise<EtfBandChanges> {
  const runs = (await db.query<{ asOf: string }>(`SELECT DISTINCT as_of::text AS "asOf" FROM etf_scores WHERE rules_version=$1 AND as_of <= $2::date ORDER BY 1 DESC LIMIT 2`, [ETF_RULES_VERSION, asOf])).rows.map((row) => row.asOf);
  if (runs.length < 2) return { asOf: runs[0] ?? null, comparable: false, changes: [] };
  const keys = await etfTopRatedKeys(top, db, runs[0]);
  if (!keys.length) return { asOf: runs[0], comparable: true, changes: [] };
  const result = await db.query<Snapshot>(`SELECT s.listing_key AS "listingKey", c.name, c.mnemonic, s.as_of::text AS "asOf", s.state, s.earned, s.evidenced_max AS "evidencedMax"
    FROM etf_scores s JOIN etf_catalog c ON c.listing_key=s.listing_key
    WHERE s.rules_version=$1 AND s.as_of=ANY($2::date[]) AND s.listing_key=ANY($3::text[])`, [ETF_RULES_VERSION, runs, keys]);
  return diffEtfBands(result.rows, keys, [runs[0], runs[1]]);
}

export async function latestEtfRun(db: Query): Promise<string | null> {
  const result = await db.query<{ asOf: string | null }>(`SELECT max(as_of)::text AS "asOf" FROM etf_scores WHERE rules_version=$1`, [ETF_RULES_VERSION]);
  return result.rows[0]?.asOf ?? null;
}

const cachedChanges = webCached(async (asOf: string) => {
  const db = getPool();
  return db ? readEtfBandChanges(db, asOf) : { ...NONE, asOf };
}, "latest-etf-band-changes", [CACHE_TAGS.scores], { bypass: () => !getPool() });

async function latestEtfBandChangesUncached(): Promise<EtfBandChanges> {
  if (process.env.DATA_MODE === "fixture" || !process.env.DATABASE_URL) return NONE;
  const db = getPool(); if (!db) return NONE;
  try {
    const asOf = await latestEtfRun(db);
    return asOf ? await cachedChanges(asOf) : NONE;
  } catch { return NONE; }
}
export const latestEtfBandChanges = cache(latestEtfBandChangesUncached);
