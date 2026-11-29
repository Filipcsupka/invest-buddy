import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { ETF_RULES_VERSION } from "@/engine/etf-score-config";
import { diffEtfBands, latestEtfRun, readEtfBandChanges } from "./etf-state-changes";

const row = (listingKey: string, asOf: string, earned: number, evidencedMax = 100, state = "rated") => ({ listingKey, name: `Fund ${listingKey}`, mnemonic: listingKey, asOf, state, earned, evidencedMax });
const runs = ["2026-11-21", "2026-11-20"] as const;

describe("diffEtfBands", () => {
  it("reports band changes in the order of the top list", () => {
    expect(diffEtfBands([
      row("A", "2026-11-20", 70), row("A", "2026-11-21", 75),
      row("B", "2026-11-20", 65), row("B", "2026-11-21", 66),
      row("C", "2026-11-20", 50), row("C", "2026-11-21", 40),
    ], ["C", "B", "A"], runs)).toEqual({ asOf: "2026-11-21", comparable: true, changes: [
      { listingKey: "C", name: "Fund C", mnemonic: "C", from: "partlyMet", to: "fewMet", asOf: "2026-11-21" },
      { listingKey: "A", name: "Fund A", mnemonic: "A", from: "mostlyMet", to: "rulesMet", asOf: "2026-11-21" },
    ] });
  });

  it("applies the incomplete data cap before comparing bands", () => {
    expect(diffEtfBands([row("A", "2026-11-20", 52, 60), row("A", "2026-11-21", 62, 68)], ["A"], runs).changes).toEqual([]);
    expect(diffEtfBands([row("A", "2026-11-20", 52, 60), row("A", "2026-11-21", 66, 80)], ["A"], runs).changes[0]).toMatchObject({ from: "mostlyMet", to: "rulesMet" });
  });

  it("skips funds not rated in both runs and funds outside the top list", () => {
    expect(diffEtfBands([row("A", "2026-11-20", 0, 0), row("A", "2026-11-21", 80), row("B", "2026-11-20", 80, 100, "insufficient"), row("B", "2026-11-21", 50)], ["A", "B"], runs).changes).toEqual([]);
    expect(diffEtfBands([row("LOW", "2026-11-20", 60), row("LOW", "2026-11-21", 40)], ["TOP"], runs).changes).toEqual([]);
  });
});

async function scoresDb(sql: string) {
  const db = new PGlite();
  await db.exec("CREATE TABLE etf_picks (symbol text, isin text, exchange text, last_seen_at timestamptz)");
  await db.exec(readFileSync("migrations/094_etf_catalog.sql", "utf8"));
  await db.exec(readFileSync("migrations/138_etf_scores.sql", "utf8"));
  await db.exec(readFileSync("migrations/141_etf_score_v3.sql", "utf8"));
  await db.exec(`CREATE TABLE etf_fund_stats (listing_key text, as_of date, total_assets numeric, total_assets_currency text, ongoing_charge_pct numeric, net_expense_ratio_pct numeric,
    category text, ret_1y_pct numeric, ret_3y_pct numeric, vol_1y_pct numeric, yield_pct numeric, holdings_count integer, PRIMARY KEY (listing_key, as_of));
    CREATE TABLE asset_bars (vendor_symbol text, bar_date date, close numeric, PRIMARY KEY (vendor_symbol, bar_date));
    INSERT INTO asset_bars VALUES ('EURUSD.FOREX', CURRENT_DATE - 2, 1.25);`);
  await db.exec(sql);
  return { db, query: { query: (text: string, values?: unknown[]) => db.query(text, values) } as never };
}

const catalog = (key: string, type = "ETF", aum: number | null = null) => `('${key}','Fund ${key}','${type}','XNAS','2026-11-01','2026-11-21',${aum ?? "NULL"},'US','USD')`;
const score = (key: string, asOf: string, earned: number, version = ETF_RULES_VERSION) => `('${key}','${asOf}','${version}','[]',${earned},100,'rated')`;

describe("readEtfBandChanges", () => {
  it("compares the latest two runs of the current rules version among the top rated funds, ordered like the top list", async () => {
    const { db, query } = await scoresDb(`INSERT INTO etf_catalog(listing_key,name,instrument_type,exchange,first_seen,last_seen,aum_usd_m,listing_region,trading_currency) VALUES
      ${[catalog("A"), catalog("B"), catalog("C"), catalog("N", "ETN"), catalog("TA", "ETF", 1000), catalog("TB", "ETF", 2000)].join(",")};
      INSERT INTO etf_scores(listing_key,as_of,rules_version,rule_hits,earned,evidenced_max,state) VALUES
      ${[score("A", "2026-11-20", 65), score("A", "2026-11-21", 80), score("A", "2026-11-22", 10, "etf-v2-2026-11-12"),
        score("B", "2026-11-19", 40), score("B", "2026-11-20", 75), score("B", "2026-11-21", 75),
        score("C", "2026-11-20", 50), score("C", "2026-11-21", 40),
        score("N", "2026-11-20", 40), score("N", "2026-11-21", 99),
        score("TA", "2026-11-20", 65), score("TA", "2026-11-21", 95), score("TB", "2026-11-20", 65), score("TB", "2026-11-21", 95)].join(",")};`);
    try {
      expect(await latestEtfRun(query)).toBe("2026-11-21");
      const all = await readEtfBandChanges(query, "2026-11-21");
      expect(all.asOf).toBe("2026-11-21");
      expect(all.comparable).toBe(true);
      expect(all.changes.map((change) => [change.listingKey, change.from, change.to])).toEqual([
        ["TB", "mostlyMet", "rulesMet"], ["TA", "mostlyMet", "rulesMet"], ["A", "mostlyMet", "rulesMet"], ["C", "partlyMet", "fewMet"],
      ]);
      expect((await readEtfBandChanges(query, "2026-11-21", 1)).changes.map((change) => change.listingKey)).toEqual(["TB"]);
    } finally { await db.close(); }
  }, 20_000);

  it("keeps the compared cohort on the requested run when a newer run exists", async () => {
    const { db, query } = await scoresDb(`INSERT INTO etf_catalog(listing_key,name,instrument_type,exchange,first_seen,last_seen,aum_usd_m,listing_region,trading_currency) VALUES ${[catalog("A"), catalog("B")].join(",")};
      INSERT INTO etf_scores(listing_key,as_of,rules_version,rule_hits,earned,evidenced_max,state) VALUES
      ${[score("A", "2026-11-20", 65), score("A", "2026-11-21", 90), score("B", "2026-11-20", 65), score("B", "2026-11-21", 50),
        score("A", "2026-11-22", 30), score("B", "2026-11-22", 99)].join(",")};`);
    try {
      const older = await readEtfBandChanges(query, "2026-11-21", 1);
      expect(older).toEqual({ asOf: "2026-11-21", comparable: true, changes: [expect.objectContaining({ listingKey: "A", from: "mostlyMet", to: "rulesMet", asOf: "2026-11-21" })] });
      expect((await readEtfBandChanges(query, "2026-11-22", 1)).changes.map((change) => [change.listingKey, change.from, change.to])).toEqual([["B", "partlyMet", "rulesMet"]]);
    } finally { await db.close(); }
  }, 20_000);

  it("says a comparison is not possible with a single run", async () => {
    const { db, query } = await scoresDb(`INSERT INTO etf_catalog(listing_key,name,instrument_type,exchange,first_seen,last_seen,aum_usd_m,listing_region,trading_currency) VALUES ${catalog("A")};
      INSERT INTO etf_scores(listing_key,as_of,rules_version,rule_hits,earned,evidenced_max,state) VALUES ${score("A", "2026-11-21", 80)}, ${score("A", "2026-11-20", 60, "etf-v2-2026-11-12")};`);
    try {
      expect(await readEtfBandChanges(query, "2026-11-21")).toEqual({ asOf: "2026-11-21", comparable: false, changes: [] });
    } finally { await db.close(); }
  }, 20_000);
});
