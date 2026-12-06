import { requireSecUserAgent } from "../collectors/sec-user-agent";
import { REVENUE_CONCEPTS } from "../collectors/sources/frames";
import { fundamentalsHistory, type Queryable } from "../db/history";
import { eodhdPrivateUse } from "./eodhd-private-use";

/** SEC companyfacts quarters and EODHD half-years use only comparable filed periods. */
export interface SecFact { start?: string; end: string; val: number; accn: string; fy: number; fp: string; form: string; filed: string; frame?: string }
export interface CompanyFacts { facts: { "us-gaap"?: Record<string, { units: Record<string, SecFact[]> }> } }
export interface RevenueResult { currentGrowth: number; priorGrowth: number; revenueAccelerating: boolean; revenueDeclining: boolean; period: string; periodEnd: string; publishedAt: string; source: string; detail?: string }
type RevenueQuarter = SecFact & { derived?: "fy-minus-quarters" | "fy-minus-9m" };
const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
const duration = (fact: SecFact) => fact.start ? day(fact.end) - day(fact.start) : NaN;
const valid = (fact: SecFact, asOf: string) => fact.filed <= asOf && fact.end <= asOf && Number.isFinite(fact.val) && fact.val > 0 &&
  Number.isInteger(fact.fy) && Number.isFinite(day(fact.end)) && Number.isFinite(day(fact.filed));
const fiscalQuarter = (fact: SecFact) => /^Q[1-4]$/.test(fact.fp) && ["10-Q", "10-K", "EODHD"].includes(fact.form) && duration(fact) >= 70 && duration(fact) <= 105;
const eodhdHalf = (fact: SecFact) => fact.form === "EODHD" && duration(fact) >= 170 && duration(fact) <= 195;
const annual = (fact: SecFact) => fact.form === "10-K" && fact.fp === "FY" && duration(fact) >= 350 && duration(fact) <= 380;
const nineMonths = (fact: SecFact) => fact.form === "10-Q" && fact.fp === "Q3" && duration(fact) >= 250 && duration(fact) <= 300;

function latestByFiling(facts: SecFact[], kind: (fact: SecFact) => boolean): SecFact[] {
  const byFiling = new Map<string, SecFact>();
  for (const fact of facts.filter(kind)) {
    // A filing also contains comparatives with its focus labels. Its latest
    // period end is the one described by fy/fp.
    const old = byFiling.get(fact.accn);
    if (!old || old.end < fact.end) byFiling.set(fact.accn, fact);
  }
  return [...byFiling.values()].filter((fact) => day(fact.filed) - day(fact.end) >= 0 && day(fact.filed) - day(fact.end) <= 180);
}

function newer(fact: SecFact, old?: SecFact) {
  return !old || fact.end > old.end || (fact.end === old.end && fact.filed > old.filed);
}

function quarters(facts: SecFact[], asOf: string): Map<string, RevenueQuarter> {
  const eligible = facts.filter((fact) => valid(fact, asOf));
  const byPeriod = new Map<string, RevenueQuarter>();
  for (const fact of latestByFiling(eligible, (item) => fiscalQuarter(item) && (item.form === "10-Q" || item.form === "EODHD"))) {
    const key = `${fact.fy}:${fact.fp}`;
    if (newer(fact, byPeriod.get(key))) byPeriod.set(key, fact);
  }
  const years = new Map<number, SecFact>();
  for (const fact of latestByFiling(eligible, annual)) if (newer(fact, years.get(fact.fy))) years.set(fact.fy, fact);
  const ytd = new Map<number, SecFact>();
  for (const fact of latestByFiling(eligible, nineMonths)) if (newer(fact, ytd.get(fact.fy))) ytd.set(fact.fy, fact);

  for (const [fy, fullYear] of years) {
    const key = `${fy}:Q4`;
    if (byPeriod.has(key)) continue;
    const q3 = byPeriod.get(`${fy}:Q3`);
    const nine = ytd.get(fy);
    const matchingNine = nine && nine.start === fullYear.start && (!q3 || nine.end === q3.end);
    const interimEnd = q3?.end ?? (matchingNine ? nine.end : undefined);
    const q4Days = interimEnd ? day(fullYear.end) - day(interimEnd) : NaN;
    if (!interimEnd || q4Days < 70 || q4Days > 105) continue;
    const q1 = byPeriod.get(`${fy}:Q1`), q2 = byPeriod.get(`${fy}:Q2`);
    const contiguous = q1 && q2 && q3 && q1.start === fullYear.start && day(q2.start!) === day(q1.end) + 1 &&
      day(q3.start!) === day(q2.end) + 1;
    const firstThree = contiguous ? q1.val + q2.val + q3.val : matchingNine ? nine.val : null;
    if (firstThree === null || fullYear.val - firstThree <= 0) continue;
    byPeriod.set(key, { ...fullYear, start: new Date((day(interimEnd) + 1) * 86_400_000).toISOString().slice(0, 10),
      fp: "Q4", val: fullYear.val - firstThree, derived: contiguous ? "fy-minus-quarters" : "fy-minus-9m" });
  }
  return byPeriod;
}

function halfYears(facts: SecFact[], asOf: string): SecFact[] {
  const byEnd = new Map<string, SecFact>();
  for (const fact of latestByFiling(facts.filter((item) => valid(item, asOf)), eodhdHalf)) {
    if (newer(fact, byEnd.get(fact.end))) byEnd.set(fact.end, fact);
  }
  return [...byEnd.values()].sort((a, b) => b.end.localeCompare(a.end));
}

function halfYearRevenue(facts: SecFact[], asOf: string, source: string): RevenueResult | null {
  const halves = halfYears(facts, asOf);
  const [latest, priorHalf, yearAgoHalf, priorYearAgoHalf] = halves;
  if (!latest || !priorHalf || !yearAgoHalf || !priorYearAgoHalf || day(asOf) - day(latest.filed) > 200) return null;
  const series = [latest, priorHalf, yearAgoHalf, priorYearAgoHalf];
  if (series.slice(0, -1).some((fact, index) => day(fact.start!) !== day(series[index + 1].end) + 1)) return null;
  const yearGap = day(latest.end) - day(yearAgoHalf.end);
  const priorYearGap = day(priorHalf.end) - day(priorYearAgoHalf.end);
  if (yearGap < 350 || yearGap > 380 || priorYearGap < 350 || priorYearGap > 380) return null;
  const currentGrowth = (latest.val / yearAgoHalf.val - 1) * 100;
  const priorGrowth = (priorHalf.val / priorYearAgoHalf.val - 1) * 100;
  return { currentGrowth, priorGrowth, revenueAccelerating: currentGrowth > priorGrowth, revenueDeclining: currentGrowth < 0,
    period: `half ended ${latest.end}`, periodEnd: latest.end, publishedAt: latest.filed, source };
}

export function revenueFromCompanyFacts(data: CompanyFacts, asOf: string): RevenueResult | null {
  const gaap = data.facts["us-gaap"] ?? {};
  const candidates: RevenueResult[] = [];
  for (const concept of REVENUE_CONCEPTS) {
    // Each calculation stays within one GAAP concept and one SEC unit.
    const facts = gaap[concept]?.units?.USD;
    if (!facts) continue;
    const source = `https://data.sec.gov/api/xbrl/companyfacts/CIK${String((data as CompanyFacts & { cik?: number }).cik ?? "").padStart(10, "0")}.json`;
    // LSE fixture inventory (3 captured issuers): ULVR has half-year spans but lacks currency and several report dates;
    // SHEL has quarterly spans; HSBA's latest row lacks currency. The captured ULVR is one vendor/parser case, not proof
    // that any of the other 22 LSE names fail for the same reason. No fixture inventory can split all 25 names by cause.
    const latestEodhd = facts.filter((fact) => valid(fact, asOf) && fact.form === "EODHD")
      .sort((a, b) => b.end.localeCompare(a.end))[0];
    if (latestEodhd && eodhdHalf(latestEodhd)) {
      const half = halfYearRevenue(facts, asOf, source);
      if (half) candidates.push(half);
      continue;
    }
    const byPeriod = quarters(facts, asOf);
    const latest = [...byPeriod.values()].sort((a, b) => b.end.localeCompare(a.end))[0];
    if (!latest || day(asOf) - day(latest.filed) > 100) continue;
    const q = Number(latest.fp.slice(1));
    const priorQuarter = byPeriod.get(`${q === 1 ? latest.fy - 1 : latest.fy}:${q === 1 ? "Q4" : `Q${q - 1}`}`);
    const yearAgo = byPeriod.get(`${latest.fy - 1}:${latest.fp}`);
    const priorYearAgo = priorQuarter && byPeriod.get(`${priorQuarter.fy - 1}:${priorQuarter.fp}`);
    if (!priorQuarter || !yearAgo || !priorYearAgo || priorQuarter.end >= latest.end || yearAgo.end >= latest.end) continue;
    const currentGrowth = (latest.val / yearAgo.val - 1) * 100;
    const priorGrowth = (priorQuarter.val / priorYearAgo.val - 1) * 100;
    const derived = [latest, priorQuarter, yearAgo, priorYearAgo].filter((fact) => fact.derived)
      .map((fact) => `${fact.fp} FY${fact.fy} derived from 10-K (${fact.derived === "fy-minus-9m" ? "FY minus 9M" : "FY minus Q1–Q3"})`);
    candidates.push({ currentGrowth, priorGrowth, revenueAccelerating: currentGrowth > priorGrowth, revenueDeclining: currentGrowth < 0,
      period: `${latest.fp} FY${latest.fy}`, periodEnd: latest.end, publishedAt: latest.filed, source,
      ...(derived.length ? { detail: [...new Set(derived)].join("; ") } : {}) });
  }
  return candidates.sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.publishedAt.localeCompare(a.publishedAt))[0] ?? null;
}
const cache = new Map<string, { day: string; value: unknown }>();
let previousRequest = 0;
/** Test hook: number of cached SEC bodies. */
export const secCacheSize = () => cache.size;
/**
 * `keep` caches the parsed body for the day. Only the shared ticker index is kept: a companyfacts body is several MB and is
 * read once per symbol, so keeping them grew reconcile's heap with every universe name until it ran out of memory (2026-11-07, 511 names).
 */
async function secJson<T>(url: string, keep = false): Promise<T> {
  const day = new Date().toISOString().slice(0,10);
  const saved = cache.get(url);
  if (saved?.day === day) return saved.value as T;
  const userAgent = requireSecUserAgent(process.env.SEC_USER_AGENT);
  const wait = Math.max(0, 250 - (Date.now() - previousRequest));
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
  previousRequest = Date.now();
  const response = await fetch(url, { headers: { "user-agent": userAgent, accept: "application/json" }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`SEC HTTP ${response.status}`);
  const value = await response.json() as T;
  if (keep) cache.set(url, { day, value });
  return value;
}
export async function secRevenue(symbol: string, asOf: string): Promise<RevenueResult | null> {
  const tickers = await secJson<Record<string, { ticker: string; cik_str: number }>>("https://www.sec.gov/files/company_tickers.json", true);
  const company = Object.values(tickers).find((entry) => entry.ticker.toUpperCase() === symbol.toUpperCase());
  if (!company) return null;
  const cik = String(company.cik_str).padStart(10,"0");
  const url = `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`;
  const facts = await secJson<CompanyFacts>(url);
  const result = revenueFromCompanyFacts(facts, asOf);
  return result ? { ...result, source: url } : null;
}

const HISTORY_YEARS = 4;
const companyfactsSource = (cik: number) => `https://data.sec.gov/api/xbrl/companyfacts/CIK${String(cik).padStart(10, "0")}.json`;

/**
 * Same calculation as `secRevenue`, but from the SEC facts D18 stored in `fundamentals_pit` (read through `fundamentalsHistory`, so the
 * `sec` display flag applies). Unknown (null) when the flag is off, the ticker has no stored facts or CIK, a quarter is missing, or the
 * issuer files 20-F/6-K (no 10-Q or 10-K quarters to compare). Facts filed after `asOf` are ignored.
 */
export async function secRevenueStored(db: Queryable, symbol: string, asOf: string): Promise<RevenueResult | null> {
  const cikRow = await db.query<{ cik: string | number | null }>("SELECT cik FROM instrument_ids WHERE ticker = $1 AND valid_to IS NULL AND cik IS NOT NULL LIMIT 1", [symbol]);
  const cik = Number(cikRow.rows[0]?.cik);
  if (!Number.isInteger(cik) || cik <= 0) return null;
  const from = new Date(`${asOf}T00:00:00Z`);
  from.setUTCFullYear(from.getUTCFullYear() - HISTORY_YEARS);
  const usGaap: Record<string, { units: Record<string, SecFact[]> }> = {};
  for (const concept of REVENUE_CONCEPTS) {
    const facts: SecFact[] = [];
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof fundamentalsHistory>> = await fundamentalsHistory(db, symbol, concept, { from: from.toISOString().slice(0, 10), to: asOf, limit: 500, cursor });
      for (const row of page.rows) {
        if (row.unit !== "USD" || row.fy === null || row.fp === null) continue;
        facts.push({ ...(row.periodStart ? { start: row.periodStart } : {}), end: row.periodEnd, val: row.value, accn: row.accession, fy: row.fy, fp: row.fp, form: row.form, filed: row.filed });
      }
      cursor = page.nextCursor;
    } while (cursor);
    if (facts.length) usGaap[concept] = { units: { USD: facts } };
  }
  const result = revenueFromCompanyFacts({ facts: { "us-gaap": usGaap }, cik } as CompanyFacts & { cik: number }, asOf);
  return result ? { ...result, source: companyfactsSource(cik) } : null;
}

export async function eodhdRevenueStored(db: Queryable, symbol: string, asOf: string): Promise<RevenueResult | null> {
  const from = new Date(`${asOf}T00:00:00Z`);
  from.setUTCFullYear(from.getUTCFullYear() - HISTORY_YEARS);
  const result = await db.query<{ unit: string; period_start: string; period_end: string; value: string; accession: string; fy: number; fp: string; filed: string }>(
    `SELECT unit,period_start::text,period_end::text,value::text,accession,fy,fp,filed::text
       FROM fundamentals_pit WHERE ticker=$1 AND source_id='eodhd' AND concept='Revenues'
         AND filed BETWEEN $2::date AND $3::date AND period_end <= $3::date
         AND first_seen_at::date <= $3::date
       ORDER BY filed DESC, id DESC`, [symbol, from.toISOString().slice(0, 10), asOf]);
  const byUnit = new Map<string, SecFact[]>();
  for (const row of result.rows) {
    const list = byUnit.get(row.unit) ?? [];
    list.push({ start: row.period_start, end: row.period_end, val: Number(row.value), accn: row.accession,
      fy: row.fy, fp: row.fp, form: "EODHD", filed: row.filed });
    byUnit.set(row.unit, list);
  }
  const candidates: RevenueResult[] = [];
  for (const facts of byUnit.values()) {
    const value = revenueFromCompanyFacts({ facts: { "us-gaap": { Revenues: { units: { USD: facts } } } } }, asOf);
    if (value) candidates.push({ ...value, period: value.period.startsWith("half ended ") ? value.period : `quarter ended ${value.periodEnd}`,
      source: "https://eodhd.com/financial-apis/stock-etfs-fundamental-data-feeds" });
  }
  return candidates.sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.publishedAt.localeCompare(a.publishedAt))[0] ?? null;
}

export function revenueLookup(db: Queryable, fallback?: (symbol: string, asOf: string) => Promise<RevenueResult | null>) {
  return async (symbol: string, asOf: string): Promise<RevenueResult | null> => {
    const [vendor, sec] = await Promise.all([
      eodhdPrivateUse() ? eodhdRevenueStored(db, symbol, asOf).catch(() => null) : null,
      secRevenueStored(db, symbol, asOf).catch(() => null),
    ]);
    if (vendor && sec) return vendor.periodEnd > sec.periodEnd && day(vendor.periodEnd) - day(sec.periodEnd) > 7 ? vendor : sec;
    return sec ?? vendor ?? (fallback ? fallback(symbol, asOf) : null);
  };
}
