import { describe, expect, it, vi } from "vitest";
import { MemoryPriceRepository } from "../db/prices";
import type { OHLCV } from "../engine/types";
import { runEodhdPricesWithCallLog, type PriceSymbol } from "./eodhd-prices";

const symbols: PriceSymbol[] = [
  { ticker: "NEW", vendorSymbol: "NEW.US", exchange: "US", code: "NEW", currency: "USD" },
  { ticker: "OLD", vendorSymbol: "OLD.US", exchange: "US", code: "OLD", currency: "USD" },
];
const history: OHLCV[] = Array.from({ length: 220 }, (_, index) => ({
  date: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10),
  open: 100, high: 102, low: 99, close: 101, volume: 1000,
}));
const latest = { ...history[0], date: "2026-12-02" };
const fixtureNow = () => new Date("2026-12-02T22:00:00Z");
const db = () => ({ query: vi.fn(async () => ({ rows: [] })) });
const client = () => ({
  eod: vi.fn(async (_symbol: string, options: { from?: string }) => options.from ? [latest] : [...history, latest]),
  splits: vi.fn(async () => []),
  eodBulkLastDay: vi.fn(async () => []),
  getCallCosts: () => ({ eod: 2, splits: 2 }),
});

describe("daily price history bootstrap", () => {
  it("backfills a promoted ticker before daily updates and stops backfilling after coverage is complete", async () => {
    const repo = new MemoryPriceRepository();
    await repo.upsertBars("NEW", [latest]);
    await repo.upsertBars("OLD", history);
    const api = client();
    const result = await runEodhdPricesWithCallLog(db() as never, api as never, repo, symbols, { mode: "daily", now: fixtureNow });
    expect(result).toMatchObject({ requested: 2, succeeded: 2, failed: 0, insufficientHistory: [] });
    expect(api.eod.mock.calls).toEqual([
      ["NEW.US", { period: "d", order: "a" }],
      ["OLD.US", expect.objectContaining({ from: expect.any(String), order: "d" })],
    ]);
    expect(await repo.countSince("NEW", "1970-01-01")).toBe(221);
    expect(repo.provenance.get("NEW")).toEqual({ sourceId: "eodhd", vendorSymbol: "NEW.US", currency: "USD" });
    api.eod.mockClear();
    await runEodhdPricesWithCallLog(db() as never, api as never, repo, symbols, { mode: "daily", now: fixtureNow });
    expect(api.eod.mock.calls.every(([, options]) => Boolean(options.from))).toBe(true);
    expect(repo.bars.get("NEW")?.size).toBe(221);
  });

  it("retains an insufficient-history result when the vendor has fewer than 200 bars", async () => {
    const repo = new MemoryPriceRepository();
    const api = client();
    api.eod.mockResolvedValue(history.slice(0, 40));
    const result = await runEodhdPricesWithCallLog(db() as never, api as never, repo, [symbols[0]], { mode: "daily", now: fixtureNow });
    expect(result).toMatchObject({ requested: 1, succeeded: 1, insufficientHistory: ["NEW"] });
    expect(repo.bars.get("NEW")?.size).toBe(40);
  });

  it("keeps dry runs free of price, revision and call-log writes", async () => {
    const repo = new MemoryPriceRepository();
    const database = db();
    await runEodhdPricesWithCallLog(database as never, client() as never, repo, [symbols[0]], { mode: "daily", now: fixtureNow, dryRun: true });
    expect(repo.bars.size).toBe(0);
    expect(repo.revisions).toEqual([]);
    expect(repo.runs).toEqual([]);
    expect(database.query).not.toHaveBeenCalled();
  });

  it("continues covered tickers when another ticker's history fetch fails", async () => {
    const repo = new MemoryPriceRepository();
    await repo.upsertBars("OLD", history);
    const api = client();
    api.eod.mockImplementation(async (symbol) => {
      if (symbol === "NEW.US") throw new Error("history unavailable");
      return [latest];
    });
    const result = await runEodhdPricesWithCallLog(db() as never, api as never, repo, symbols, { mode: "daily", now: fixtureNow });
    expect(result).toMatchObject({ requested: 2, succeeded: 1, failed: 1, failures: [{ ticker: "NEW", reason: "history unavailable" }] });
    expect(repo.bars.get("OLD")?.has(latest.date)).toBe(true);
  });

  it("retains unmapped failures alongside the history result", async () => {
    const result = await runEodhdPricesWithCallLog(db() as never, client() as never, new MemoryPriceRepository(), [symbols[0]], { mode: "daily", now: fixtureNow, unmapped: ["MISSING"] });
    expect(result).toMatchObject({ requested: 2, succeeded: 1, failed: 1, failures: [{ ticker: "MISSING", reason: "unresolved EODHD symbol or currency" }] });
  });
});
