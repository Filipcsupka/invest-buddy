import { readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";
import { EodhdClient, EodhdHttpError, type EarningsCalendar, type Fundamentals } from "../data-providers/eodhd/client";
import { parseEodhdCalendar, parseEodhdFundamentals } from "../data-providers/eodhd/fundamentals";
import { insertFundamentals } from "../collectors/sources/companyfacts";
import { insertEpsHistory } from "../db/eps-history";
import { logEodhdCalls } from "../db/asset-bars";
import { PostgresCollectorRepository } from "../db/collectors";
import { document } from "../collectors/types";
import { EPS_FACT_KEY } from "../data/eps";
import { freshnessDays } from "../data/evidence";
import { putSnapshot } from "../data/raw-store";
import { runLoggedJob } from "./job-log";
import { loadUniverse } from "../db/universe";
import { eodhdClassification } from "../universe/sector";

const SOURCE = "eodhd";
const DAY = 86_400_000;
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export interface Subject { ticker: string; vendorSymbol: string }
export interface RefreshState { attemptedAt: string; latestReportDate: string | null; lastExpectedReportDate?: string | null; latestRevenuePeriod?: string | null; latestRevenueReportDate?: string | null; latestEpsPeriod?: string | null }
export interface FundamentalsClient { fundamentals(symbol: string, filter?: string): Promise<Fundamentals>; earningsCalendar(options: { from: string; to: string }): Promise<EarningsCalendar>; getCallCosts(): Record<string, number> }
export interface RunOptions { dryRun?: boolean; maxSymbols?: number; filter?: string; only?: string[]; subjects?: Subject[]; now?: Date }

export function dueForRefresh(expected: string | null, state: RefreshState | undefined, today: string): boolean {
  if (!state) return true;
  if (state.attemptedAt.slice(0, 10) <= shift(today, -100)) return true;
  const revenueBehindEps = Boolean(state.latestEpsPeriod && (!state.latestRevenuePeriod || Date.parse(state.latestEpsPeriod) - Date.parse(state.latestRevenuePeriod) > 7 * DAY));
  const revenueBehindExpected = Boolean(expected && state.latestRevenueReportDate !== undefined && (state.latestRevenueReportDate ?? "") < shift(expected, -3));
  const earningsBehindExpected = Boolean(expected && (state.latestReportDate ?? "") < shift(expected, -3));
  if (!revenueBehindEps && !revenueBehindExpected && !earningsBehindExpected) return false;
  if (expected && state.lastExpectedReportDate !== expected) return true;
  const reference = expected ?? state.latestReportDate;
  const retryDays = reference && reference >= shift(today, -14) ? 1 : 14;
  return state.attemptedAt.slice(0, 10) <= shift(today, -retryDays);
}

/** A ticker with no EODHD mapping and no active listing is returned in `unresolved`; the run records it as a failure and continues. */
export async function loadSubjects(db: Pick<pg.Pool, "query">, only?: string[]): Promise<{ subjects: Subject[]; unresolved: string[] }> {
  const universe = (await loadUniverse(db, undefined, { collect: true })).map((row) => row.symbol).filter((ticker) => !only || only.includes(ticker));
  if (!universe.length) return { subjects: [], unresolved: [] };
  const result = await db.query<{ ticker: string; vendor_symbol: string | null }>(`SELECT i.ticker,
    COALESCE(ids.vendor_symbols->>'eodhd', s.vendor_symbol) AS vendor_symbol
    FROM instruments i
    LEFT JOIN instrument_ids ids ON ids.ticker=i.ticker AND ids.valid_to IS NULL
    LEFT JOIN LATERAL (SELECT vendor_symbol FROM symbols WHERE NOT delisted AND
      (vendor_symbol=i.ticker OR (exchange='US' AND code=i.ticker))
      ORDER BY CASE WHEN vendor_symbol=i.ticker THEN 0 ELSE 1 END, exchange LIMIT 1) s ON true
    WHERE i.ticker=ANY($1::text[]) ORDER BY i.ticker`, [universe]);
  return { subjects: result.rows.filter((row) => row.vendor_symbol).map((row) => ({ ticker: row.ticker, vendorSymbol: row.vendor_symbol! })),
    unresolved: result.rows.filter((row) => !row.vendor_symbol).map((row) => row.ticker) };
}

async function states(db: Pick<pg.Pool, "query">, today: string): Promise<Map<string, RefreshState>> {
  const result = await db.query<{ ticker: string; attempted_at: string; latest_report_date: string | null; last_expected_report_date: string | null; revenue_period: string | null; revenue_report_date: string | null; eps_period: string | null }>(
    `SELECT r.ticker,to_char(r.attempted_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS attempted_at,
      r.latest_report_date::text,r.last_expected_report_date::text, revenue.period_end::text AS revenue_period,
      revenue.filed::text AS revenue_report_date, earnings.fiscal_date_ending::text AS eps_period
     FROM eodhd_fundamentals_refresh r
     LEFT JOIN LATERAL (SELECT period_end,filed FROM fundamentals_pit WHERE ticker=r.ticker AND source_id='eodhd'
       AND concept='Revenues' AND period_end<=$1::date AND filed<=$1::date AND first_seen_at::date<=$1::date
       ORDER BY period_end DESC,filed DESC,id DESC LIMIT 1) revenue ON true
     LEFT JOIN LATERAL (SELECT fiscal_date_ending FROM eps_history WHERE ticker=r.ticker AND source_id='eodhd'
       AND fiscal_date_ending<=$1::date AND reported_date<=$1::date AND observed_at::date<=$1::date AND reported_eps IS NOT NULL
       ORDER BY fiscal_date_ending DESC,observed_at DESC LIMIT 1) earnings ON true`, [today]);
  return new Map(result.rows.map((row) => [row.ticker, { attemptedAt: row.attempted_at, latestReportDate: row.latest_report_date,
    lastExpectedReportDate: row.last_expected_report_date, latestRevenuePeriod: row.revenue_period, latestRevenueReportDate: row.revenue_report_date, latestEpsPeriod: row.eps_period }]));
}

/**
 * Stores General.Sector and General.Industry on the listing's symbols row. `sector_observed_on` keeps the day the current pair was
 * first stored, so a score date before that day does not read it. Only a non-null field overwrites; a missing one keeps the stored
 * value, so a payload without either field (a narrow filter) changes nothing.
 */
export async function storeClassification(db: Pick<pg.Pool, "query">, vendorSymbol: string, value: { sector: string | null; industry: string | null }, today: string) {
  if (!value.sector && !value.industry) return;
  await db.query(`UPDATE symbols SET sector=COALESCE($2,sector),industry=COALESCE($3,industry),
    sector_observed_on=CASE WHEN sector IS NOT DISTINCT FROM COALESCE($2,sector) AND industry IS NOT DISTINCT FROM COALESCE($3,industry) AND sector_observed_on IS NOT NULL
      THEN sector_observed_on ELSE $4::date END
    WHERE vendor_symbol=$1`, [vendorSymbol, value.sector || null, value.industry || null, today]);
}

async function collectEodhdFundamentals(db: pg.Pool | null, api: FundamentalsClient, options: RunOptions = {}) {
  const now = options.now ?? new Date();
  const today = now.toISOString().slice(0, 10);
  const from = shift(today, -14), to = shift(today, 90);
  const { subjects, unresolved } = options.subjects ? { subjects: options.subjects, unresolved: [] as string[] }
    : db ? await loadSubjects(db, options.only) : { subjects: [], unresolved: [] as string[] };
  for (const ticker of unresolved)
    process.stderr.write(`WARN ${ticker}: no EODHD mapping or active listing\n`);
  if (!subjects.length) return { calendarRows: 0, due: 0, attempted: 0, refreshed: 0, facts: 0, eps: 0, calls: 0, failures: unresolved.length, failedSymbols: unresolved.join(","), stoppedEarly: false };
  const byVendor = new Map(subjects.map((row) => [row.vendorSymbol, row.ticker]));
  const calendar = await api.earningsCalendar({ from, to }); // One bulk call for the whole window.
  const observations = parseEodhdCalendar(calendar, from, to).flatMap((row) => {
    const ticker = byVendor.get(row.vendorSymbol);
    return ticker ? [{ ...row, ticker }] : [];
  });
  if (db && !options.dryRun) {
    const raw = await putSnapshot(db, { sourceId: SOURCE, key: `earnings-calendar:${from}:${to}`, body: JSON.stringify(calendar), contentType: "application/json", fetchedAt: now });
    for (const row of observations) await db.query(`INSERT INTO earnings_calendar_snapshots
      (observed_at,observed_on,ticker,report_date,fiscal_date_ending,estimate,currency,time_of_day,source_id,raw_snapshot_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      ON CONFLICT (observed_on,ticker,report_date,source_id) DO NOTHING`,
      [now, today, row.ticker, row.reportDate, row.fiscalDateEnding, row.estimate, row.currency, row.timeOfDay, SOURCE, raw.id]);
  }
  const expected = new Map<string, string>();
  for (const row of observations) if (row.reportDate <= today && row.reportDate > (expected.get(row.ticker) ?? "")) expected.set(row.ticker, row.reportDate);
  const last = db ? await states(db, today) : new Map<string, RefreshState>();
  const due = subjects.filter((row) => dueForRefresh(expected.get(row.ticker) ?? last.get(row.ticker)?.lastExpectedReportDate ?? null, last.get(row.ticker), today))
    .sort((a, b) => (last.get(a.ticker)?.attemptedAt ?? "").localeCompare(last.get(b.ticker)?.attemptedAt ?? ""));
  const picked = due.slice(0, options.maxSymbols ?? 25);
  let facts = 0, eps = 0, attempted = 0, refreshed = 0, stoppedEarly = false;
  const failed: string[] = [...unresolved];
  const repo = db ? new PostgresCollectorRepository(db) : null;
  for (const row of picked) {
    attempted++;
    try {
      const payload = await api.fundamentals(row.vendorSymbol, options.filter);
      const parsed = parseEodhdFundamentals(payload, row.ticker, today);
      if (db && !options.dryRun) {
        await putSnapshot(db, { sourceId: SOURCE, key: `fundamentals:${row.vendorSymbol}`, body: JSON.stringify(payload), contentType: "application/json", fetchedAt: now });
        await insertFundamentals(db, parsed.rows, SOURCE);
        await storeClassification(db, row.vendorSymbol, eodhdClassification(payload.General), today);
        if (parsed.earnings.length) await insertEpsHistory(db, { symbol: row.ticker, ticker: row.vendorSymbol, quarters: parsed.earnings,
          rawBody: JSON.stringify(payload.Earnings?.History ?? {}), fetchedAt: now.toISOString() }, SOURCE);
        const latest = parsed.earnings.filter((item) => item.reportedEps !== null).at(-1);
        if (latest?.reportedDate) {
          const url = `https://eodhd.com/api/v1.1/fundamentals/${encodeURIComponent(row.vendorSymbol)}#${latest.reportedDate}`;
          const doc = document({ source: SOURCE, sourceId: SOURCE, symbol: row.ticker, docType: "EPS surprise", url,
            publishedAt: `${latest.reportedDate}T00:00:00Z`, body: `${row.ticker} EPS report dated ${latest.reportedDate}.`,
            meta: { display_allowed: false, fiscalDateEnding: latest.fiscalDateEnding } });
          const stored = await repo!.upsertDocument(doc);
          await repo!.upsertFact({ symbol: row.ticker, key: EPS_FACT_KEY, asOf: latest.reportedDate,
            value: { reportedDate: latest.reportedDate, fiscalDateEnding: latest.fiscalDateEnding, reportedEps: latest.reportedEps,
              estimatedEps: latest.estimatedEps, surprisePercent: latest.surprisePct, source: SOURCE, displayAllowed: false },
            documentIds: [stored.id], expiresAt: shift(latest.reportedDate, freshnessDays.epsBeat), sourceId: SOURCE });
        }
        await db.query(`INSERT INTO eodhd_fundamentals_refresh (ticker,attempted_at,latest_report_date,last_expected_report_date)
          VALUES ($1,$2,$3,$4) ON CONFLICT (ticker) DO UPDATE SET attempted_at=EXCLUDED.attempted_at,
            latest_report_date=GREATEST(eodhd_fundamentals_refresh.latest_report_date,EXCLUDED.latest_report_date),
            last_expected_report_date=EXCLUDED.last_expected_report_date`,
        [row.ticker, now, latest?.reportedDate ?? null, expected.get(row.ticker) ?? last.get(row.ticker)?.lastExpectedReportDate ?? null]);
      }
      facts += parsed.rows.length;
      eps += parsed.earnings.length;
      refreshed++;
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && typeof error.code === "string" && /^[0-9A-Z]{5}$/.test(error.code)) throw error;
      failed.push(row.ticker);
      const reason = error instanceof EodhdHttpError ? `HTTP ${error.status}` : error instanceof Error ? error.name : "error";
      process.stderr.write(`WARN ${row.ticker}: ${reason}\n`);
      if (error instanceof EodhdHttpError && [401, 402, 403].includes(error.status)) { stoppedEarly = true; break; }
    }
  }
  return { calendarRows: observations.length, due: due.length, attempted, refreshed, facts, eps,
    failures: failed.length, failedSymbols: failed.join(","), stoppedEarly,
    calls: Object.values(api.getCallCosts()).reduce((n, cost) => n + cost, 0) };
}

export async function runEodhdFundamentals(db: pg.Pool | null, api: FundamentalsClient, options: RunOptions = {}) {
  try { return await collectEodhdFundamentals(db, api, options); }
  finally {
    const calls = Object.values(api.getCallCosts()).reduce((sum, cost) => sum + cost, 0);
    if (db && !options.dryRun && calls > 0) await logEodhdCalls(db, "eodhd-fundamentals", calls);
  }
}

export const fundamentalsRunFailed = (result: { stoppedEarly: boolean; attempted: number; refreshed: number }) => result.stoppedEarly || result.attempted > 0 && result.refreshed === 0;

export function parseArgs(args: string[]) {
  const options: RunOptions & { fixtureDir?: string } = { dryRun: false, maxSymbols: 25 };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--fixture-dir") options.fixtureDir = args[++i];
    else if (arg === "--only") options.only = (args[++i] ?? "").split(",").filter(Boolean);
    else if (arg === "--max-symbols") options.maxSymbols = Number(args[++i]);
    else if (arg === "--filter") options.filter = args[++i];
    else if (arg === "--as-of") {
      const date = args[++i];
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) throw new Error("--as-of needs YYYY-MM-DD");
      options.now = new Date(`${date}T12:00:00Z`);
    }
    else throw new Error(`Unknown eodhd-fundamentals option ${arg}`);
  }
  if (!Number.isInteger(options.maxSymbols) || options.maxSymbols! < 1 || options.maxSymbols! > 100) throw new Error("--max-symbols needs 1..100");
  if (options.now && !options.dryRun) throw new Error("--as-of is for dry-run only");
  if (options.fixtureDir && (!options.dryRun || !options.only?.length)) throw new Error("--fixture-dir needs --dry-run and --only");
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const db = process.env.DATABASE_URL ? new pg.Pool({ connectionString: process.env.DATABASE_URL }) : null;
  if (!db && !options.fixtureDir) throw new Error("DATABASE_URL is required outside fixture dry-run");
  const api: FundamentalsClient = options.fixtureDir ? {
    earningsCalendar: () => readFile(join(options.fixtureDir!, "earnings.json"), "utf8").then((x) => JSON.parse(x) as EarningsCalendar),
    fundamentals: (symbol) => readFile(join(options.fixtureDir!, `${symbol}.json`), "utf8").then((x) => JSON.parse(x) as Fundamentals),
    getCallCosts: () => ({}),
  } : new EodhdClient();
  if (!db) options.subjects = options.only!.map((vendorSymbol) => ({ ticker: vendorSymbol.split(".")[0], vendorSymbol }));
  try {
    const result = await runEodhdFundamentals(db, api, options);
    process.stdout.write(`eodhd-fundamentals: ${JSON.stringify(result)}${options.dryRun ? " (dry run)" : ""}\n`);
    if (fundamentalsRunFailed(result)) process.exitCode = 1;
    return result;
  } finally { await db?.end(); }
}
if (/(?:^|[/\\])eodhd-fundamentals\.(?:ts|js)$/.test(process.argv[1] ?? ""))
  void runLoggedJob("eodhd-fundamentals", main, { store: process.argv.includes("--dry-run") ? null : undefined });
