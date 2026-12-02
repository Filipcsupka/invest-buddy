import { expect, it, vi } from "vitest";
import { loadSplitActions } from "./corporate-actions";
import { PGlite } from "@electric-sql/pglite";

it("reads vendor actions by action date for historical scoring", async () => {
  const query = vi.fn().mockResolvedValue({ rows: [{ ticker: "NVDA", action_date: "2024-06-10", ratio: "10" }] });
  const actions = await loadSplitActions({ query } as never, ["NVDA"], "2024-06-11");
  expect(actions.get("NVDA")).toEqual([{ actionDate: "2024-06-10", ratio: 10 }]);
  expect(query.mock.calls[0][0]).toContain("detected_by='vendor'");
  expect(query.mock.calls[0][0]).not.toContain("observed_at");
  expect(query.mock.calls[0][1]).toEqual([["NVDA"], "2024-06-11"]);
});

it("keeps historical vendor splits and excludes heuristic and future actions", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE corporate_actions (ticker text, action_date date, ratio numeric, detected_by text, kind text, observed_at timestamptz);
      INSERT INTO corporate_actions VALUES
      ('NVDA','2024-06-10',10,'vendor','split','2026-12-01'),
      ('CRASH','2024-06-10',2,'heuristic','split','2024-06-10'),
      ('FUTURE','2024-06-12',4,'vendor','split','2024-06-10'),
      ('REVERSE','2024-06-10',0.1,'vendor','reverse_split','2026-12-01');`);
    const actions = await loadSplitActions(db as never, ["NVDA", "CRASH", "FUTURE", "REVERSE"], "2024-06-11");
    expect([...actions.keys()]).toEqual(["NVDA", "REVERSE"]);
    expect(actions.get("NVDA")).toEqual([{ actionDate: "2024-06-10", ratio: 10 }]);
    expect(actions.get("REVERSE")).toEqual([{ actionDate: "2024-06-10", ratio: 0.1 }]);
  } finally { await db.close(); }
});
