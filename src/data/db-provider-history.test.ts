import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, expect, it } from "vitest";
import { LastKnownEvidence } from "../components/last-known-evidence";
import { migratedTestDb, type TestDb } from "../db/economy-testdb";
import { DatabaseUniverseProvider } from "./db-provider";

let ctx: TestDb;
beforeAll(async () => {
  ctx = await migratedTestDb();
  await ctx.db.exec("INSERT INTO instruments (ticker,name,sector,source) VALUES ('HISTORY','History','Technology','guide')");
}, 180_000);
afterAll(async () => { await ctx.db.close(); });

it("keeps same-date positive and negative revisions as overdue held context with original dates", async () => {
  await ctx.db.exec("BEGIN");
  const insert = async (field: string, value: boolean) => ctx.db.query(`INSERT INTO consensus_findings
    (symbol,field,as_of,value,agreement,agent_values,evidence_refs,verified,reason,reconciled_at,carried_from)
    VALUES ('HISTORY',$1,'2026-07-15',$2,'agree','{}',$3,true,'verified','2026-07-15T12:00:00Z','2026-07-10')`, [field, value, JSON.stringify([{ url: "https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json", publishedAt: "2026-07-01" }])]);
  await insert("guidanceRaised", true);
  await insert("guidanceCut", true);
  await insert("epsBeat", true);
  await ctx.db.exec("UPDATE consensus_findings SET value=false WHERE symbol='HISTORY' AND field='epsBeat'");
  await ctx.db.exec("UPDATE consensus_findings SET value=NULL,verified=false,agreement='single',evidence_refs='[]' WHERE symbol='HISTORY'");
  await ctx.db.exec("COMMIT");
  const history = await ctx.db.query("SELECT * FROM consensus_findings_history ORDER BY id");
  expect(history.rows).toHaveLength(4);
  const provider = new DatabaseUniverseProvider(ctx.pool, "2026-12-03", true);
  expect(await provider.fundamentals("HISTORY")).toMatchObject({ guidanceRaised: null, epsBeat: null, earningsMissAndGuidanceCut: null });
  const result = provider.provenance.get("HISTORY")!;
  expect(result).toMatchObject({
    expiredFields: ["epsBeat", "guidanceCut", "guidanceRaised"],
    lastKnown: {
      guidanceRaised: { value: true, verifiedAt: "2026-07-10", basisDate: "2026-07-01", sources: [{ kind: "xbrl", publishedAt: "2026-07-01" }] },
      guidanceCut: { value: true, verifiedAt: "2026-07-10", basisDate: "2026-07-01" },
      epsBeat: { value: false, verifiedAt: "2026-07-10", basisDate: "2026-07-10" },
    },
  });
  for (const locale of ["en", "sk"] as const) {
    const html = renderToStaticMarkup(createElement(LastKnownEvidence, { locale, result, held: true }));
    expect(html).toContain(locale === "en" ? "In portfolio" : "V portfóliu");
    expect(html).toContain(locale === "en" ? "Overdue" : "Neaktuálny údaj");
    expect(html).toContain(locale === "en" ? "Guidance cut" : "Znížený výhľad");
    expect(html).not.toContain(locale === "en" ? "Missing evidence" : "Údaje chýbajú");
  }
  expect((await ctx.db.query("SELECT * FROM consensus_findings_history ORDER BY id")).rows).toEqual(history.rows);
});

it("selects the latest eligible live value ahead of older history and skips future or unconfirmed replacements", async () => {
  await ctx.db.exec(`INSERT INTO consensus_findings
    (symbol,field,as_of,value,agreement,agent_values,evidence_refs,verified,reason,reconciled_at)
    VALUES ('HISTORY','guidanceRaised','2026-07-20',false,'agree','{}','[]',true,'live verified','2026-07-20'),
      ('HISTORY','guidanceRaised','2026-07-21',true,'disputed','{}','[]',true,'disputed','2026-07-21'),
      ('HISTORY','guidanceRaised','2026-07-22',true,'agree','{}','[]',false,'unverified','2026-07-22'),
      ('HISTORY','guidanceRaised','2026-12-04',true,'agree','{}','[]',true,'future','2026-12-04')`);
  const history = await ctx.db.query("SELECT * FROM consensus_findings_history ORDER BY id");
  const provider = new DatabaseUniverseProvider(ctx.pool, "2026-12-03", true);
  await provider.fundamentals("HISTORY");
  expect(provider.provenance.get("HISTORY")?.lastKnown?.guidanceRaised).toMatchObject({ value: false, verifiedAt: "2026-07-20", basisDate: "2026-07-20" });
  expect((await ctx.db.query("SELECT * FROM consensus_findings_history ORDER BY id")).rows).toEqual(history.rows);
});
