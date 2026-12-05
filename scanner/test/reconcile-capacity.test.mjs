import { PGlite } from "@electric-sql/pglite";
import { test as it } from "node:test";
import assert from "node:assert/strict";
import { gateTradingDay, readReconciliationDates, reconciliationLease } from "../gate-db.mjs";

it("filters forty fresh unjudged gates before allocating a stale market-date slot", async () => {
  const db = new PGlite();
  try {
    await db.exec("CREATE TABLE scheduled_gates (gate_date date PRIMARY KEY,extracted_at timestamptz,judged_at timestamptz); CREATE TABLE reconcile_runs (as_of date PRIMARY KEY,completed_at timestamptz); CREATE TABLE job_runs (run_id uuid PRIMARY KEY,job text,started_at timestamptz,ended_at timestamptz,status text,counts jsonb)");
    const first = new Date("2026-09-01T00:00:00Z");
    for (let i = 0; i < 40; i++) {
      const date = new Date(+first + i * 86400000).toISOString().slice(0, 10);
      await db.query("INSERT INTO scheduled_gates VALUES ($1,'2026-12-01',NULL)", [date]);
      await db.query("INSERT INTO reconcile_runs VALUES ($1,'2026-12-02') ON CONFLICT DO NOTHING", [gateTradingDay(date)]);
    }
    const stale = gateTradingDay("2026-10-13");
    await db.query("INSERT INTO scheduled_gates VALUES ('2026-10-13','2026-12-01',NULL)");
    const result = await readReconciliationDates(db, "2026-12-03");
    assert.deepEqual(result.dates, ["2026-12-03", stale]);
    assert.equal(result.pendingDates, 1);
    assert.equal(result.unmappedGates, 0);
  } finally { await db.close(); }
});

it("deduplicates stale market dates before the limit and reports the tail and unmapped gates", async () => {
  const db = new PGlite();
  try {
    await db.exec("CREATE TABLE scheduled_gates (gate_date date PRIMARY KEY,extracted_at timestamptz,judged_at timestamptz); CREATE TABLE reconcile_runs (as_of date PRIMARY KEY,completed_at timestamptz); CREATE TABLE job_runs (run_id uuid PRIMARY KEY,job text,started_at timestamptz,ended_at timestamptz,status text,counts jsonb)");
    await db.query("INSERT INTO scheduled_gates SELECT '2026-09-01'::date+i,'2026-12-01',NULL FROM generate_series(0,69) AS i");
    await db.query("INSERT INTO scheduled_gates VALUES ('2000-01-01','2026-12-01',NULL)");
    const result = await readReconciliationDates(db, "2026-12-03");
    assert.equal(result.selected.length, 40);
    assert.equal(new Set(result.selected).size, 40);
    assert.ok(result.pendingDates > 40);
    assert.equal(result.unmappedGates, 1);
  } finally { await db.close(); }
});

it("rotates reconciliation beyond forty failing dates with owner-safe progress across invocations", async () => {
  const db = new PGlite();
  try {
    await db.exec("CREATE TABLE scheduled_gates (gate_date date PRIMARY KEY,extracted_at timestamptz,judged_at timestamptz); CREATE TABLE reconcile_runs (as_of date PRIMARY KEY,completed_at timestamptz); CREATE TABLE job_runs (run_id uuid PRIMARY KEY,job text,started_at timestamptz,ended_at timestamptz,status text,counts jsonb)");
    await db.query("INSERT INTO scheduled_gates SELECT '2026-09-01'::date+i,'2026-12-01',NULL FROM generate_series(0,69) AS i");
    const current = "2026-12-03";
    await reconciliationLease(db, "first", "claim");
    const first = await readReconciliationDates(db, current);
    assert.equal(first.selected.length, 40);
    for (const date of first.selected) await reconciliationLease(db, "first", "advance", date);
    await reconciliationLease(db, "first", "release");
    await reconciliationLease(db, "second", "claim");
    const second = await readReconciliationDates(db, current);
    assert.ok(!first.selected.includes(second.selected[0]));
    assert.equal(second.dates[0], current);
    assert.equal(second.pendingDates, first.pendingDates);
    await assert.rejects(reconciliationLease(db, "first", "advance", current), /unavailable/);
    await assert.rejects(reconciliationLease(db, "first", "release"), /unavailable/);
    await assert.rejects(reconciliationLease(db, "third", "claim"), /unavailable/);
    await db.query("INSERT INTO reconcile_runs VALUES ($1,'2026-12-02')", [second.selected[0]]);
    const after = await readReconciliationDates(db, current);
    assert.equal(after.pendingDates, first.pendingDates - 1);
    await db.query("UPDATE job_runs SET started_at=now()-interval '700 seconds'");
    await reconciliationLease(db, "third", "claim");
    await assert.rejects(reconciliationLease(db, "second", "advance", current), /unavailable/);
    assert.equal((await readReconciliationDates(db, current)).selected[0], after.selected[0]);
  } finally { await db.close(); }
});
