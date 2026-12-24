import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Viewer } from "@/viewer/viewer";

const pool = vi.hoisted(() => ({ opened: vi.fn(), queries: [] as string[] }));
vi.mock("@/db/pool", () => ({
  getPool: () => {
    pool.opened();
    return {
      query: async (sql: string) => {
        pool.queries.push(sql);
        if (sql.includes("FROM etf_catalog c")) return { rows: [{ listing_key: "DE0000000001", name: "Stored fund", exchange: "XETR", instrument_type: "ETF", enrichment_status: "ok", first_seen: "2026-11-01", last_seen: "2026-11-01", shortlist: false }] };
        if (sql.includes("count(*)")) return { rows: [{ holdings_total: "120", holdings: "2026-11-01", exposure: null }] };
        if (sql.includes("FROM etf_holdings")) return { rows: [{ position: 51, name: "Pooled row 51", weight_pct: 1 }] };
        return { rows: [] };
      },
    };
  },
}));
vi.mock("@/viewer/get-viewer", async (original) => ({
  ...await original<typeof import("@/viewer/get-viewer")>(),
  getViewer: async (): Promise<Viewer> => ({ tier: "free", preview: false, userId: "passive", plan: "passive" }),
}));
import { etfPageExists } from "./availability";
import TabPage from "./[key]/[tab]/page";

const area = "etf/fund/DE0000000001/holdings";
const load = (page: string) => TabPage({ params: Promise.resolve({ locale: "en", key: "DE0000000001", tab: "holdings" }), searchParams: Promise.resolve({ page }) });

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgres://stored");
  vi.stubEnv("MARKETS_VIEWS", "on");
  vi.stubEnv("EODHD_PRIVATE_USE", "on");
  pool.opened.mockClear();
  pool.queries.length = 0;
});
afterEach(() => vi.unstubAllEnvs());

it("keeps the status check and the page on the fixture holdings, with no pool opened", async () => {
  vi.stubEnv("DATA_MODE", "fixture");
  expect(await etfPageExists(area, new URLSearchParams("page=2"))).toBe(false);
  expect(await etfPageExists(area, new URLSearchParams())).toBe(true);
  await expect(load("2")).rejects.toThrow(/404|NOT_FOUND/);
  const html = renderToStaticMarkup(await load("1"));
  expect(html).toContain("frame page");
  expect(html).not.toContain("Pooled row 51");
  expect(pool.opened).not.toHaveBeenCalled();
  expect(pool.queries).toEqual([]);
});

it("reads the fund row and one holdings count for the stored status check", async () => {
  vi.stubEnv("DATA_MODE", "db");
  expect(await etfPageExists(area, new URLSearchParams("page=3"))).toBe(true);
  expect(pool.queries).toHaveLength(2);
  expect(pool.queries[0]).toContain("FROM etf_catalog c");
  expect(pool.queries[1]).toBe("SELECT count(*) AS holdings_total FROM etf_holdings WHERE listing_key=$1");
  expect(await etfPageExists(area, new URLSearchParams("page=4"))).toBe(false);
  pool.queries.length = 0;
  expect(await etfPageExists(area, new URLSearchParams())).toBe(true);
  expect(pool.queries).toHaveLength(1);
});

it("reads the stored holdings rows for the page", async () => {
  vi.stubEnv("DATA_MODE", "db");
  expect(renderToStaticMarkup(await load("2"))).toContain("Pooled row 51");
  expect(pool.queries.some((sql) => sql.includes("FROM etf_holdings") && sql.includes("OFFSET"))).toBe(true);
});
