import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import bulkFixture from "../data-providers/eodhd/fixtures/bulk-eod.json";
import historyFixture from "../data-providers/eodhd/fixtures/eod.json";
import { EodhdHttpError, type BulkLastDayBar, type BulkSplit, type EodBar, type Split } from "../data-providers/eodhd/client";
import { insertMemoryCorporateActions } from "../db/corporate-actions";
import type { CorporateAction } from "../data/corporate-actions";
import { MemoryPriceRepository } from "../db/prices";
import { rawBar, barsFromHistory, loadEodhdPriceSymbols, priceExitCode, runEodhdPrices, splitActions, type PriceSymbol } from "./eodhd-prices";

const costs = (eod = 0, splits = 0, bulk = 0) => ({ "exchanges-list": 0, "exchange-symbol-list": 0, eod, splits, "eod-bulk-last-day": bulk, fundamentals: 0, "calendar/earnings": 0, news: 0, "sec-filings/form4": 0 });
const symbols: PriceSymbol[] = [
  { ticker: "MSFT", vendorSymbol: "MSFT.US", exchange: "US", code: "MSFT", currency: "USD" },
  { ticker: "NVDA", vendorSymbol: "NVDA.US", exchange: "US", code: "NVDA", currency: "USD" },
];
const noBulk = async () => { throw new Error("bulk should not be called"); };
const fixtureNow = () => new Date("2026-08-18T22:00:00Z");
const real = (name: string) => JSON.parse(readFileSync(join(process.cwd(), "src/data-providers/eodhd/fixtures/real", name), "utf8")).response;

describe("EODHD prices", () => {
  it("keeps real NVDA pre-split prices and restores traded volume", () => {
    const actions = splitActions("NVDA", real("nvda-splits.json") as Split[]);
    const bars = barsFromHistory(real("nvda-split-eod.json") as EodBar[], actions);
    expect(bars.find((bar) => bar.date === "2024-06-07")).toMatchObject({ close: 1208.88, volume: 41_238_577.6 });
    expect(bars.find((bar) => bar.date === "2024-06-10")).toMatchObject({ close: 121.79, volume: 314_162_688 });
  });
  it("keeps three LSE closes in the vendor's GBX unit", () => {
    for (const [name, close] of [["vod", 119.4], ["hsba", 1307.4], ["shel", 3784]] as const) {
      const general = real(`lse-${name}-general.json`);
      const bars = barsFromHistory(real(`lse-${name}-eod.json`) as EodBar[]);
      expect(general.CurrencyCode).toBe("GBX");
      expect(bars.at(-1)?.close).toBe(close);
    }
  });
  it("stores raw OHLC and reverses split adjustments in reported volume without dividend look-ahead", () => {
    expect(rawBar(historyFixture[0])).toEqual({ date: "2024-01-02", open: 295.05, high: 297.28, low: 295.05, close: 297.04, volume: 4458400 });
    expect(rawBar({ date: "2026-10-20", open: 200, high: 210, low: 190, close: 205, adjusted_close: 102.5, volume: 1000 })).toMatchObject({ close: 205, volume: 1000 });
    expect(rawBar({ date: "2026-10-20", open: 1, high: 2, low: 1, close: 1.5, volume: 10 })).toMatchObject({ close: 1.5 });
    expect(() => rawBar({ date: "2026-10-20", open: 1, high: 2, low: 1, close: null, volume: 10 })).toThrow(/raw/);
    const actions = splitActions("MSFT", [{ date: "2024-01-03", split: "4.000000/1.000000" }, { date: "2024-01-04", split: "1.000000/8.000000" }]);
    expect(actions.map((a) => [a.kind, a.ratio, a.detectedBy])).toEqual([["split", 4, "vendor"], ["reverse_split", 0.125, "vendor"]]);
    const prior = [{ ...actions[0], ratio: 2, detectedBy: "heuristic" as const }];
    expect(insertMemoryCorporateActions(prior, [actions[0]])).toBe(1);
    expect(prior[0]).toEqual(actions[0]);
    expect(insertMemoryCorporateActions(prior, [actions[0]])).toBe(0);
    expect(barsFromHistory([...historyFixture].reverse(), actions).map((b) => b.volume)).toEqual([4458400 / 0.5, 3114800 / 0.125]);
    expect(() => splitActions("X", [{ date: "2024-01-03", split: "bad" }])).toThrow(/split ratio/);
  });

  it("uses individual EOD and splits for small daily groups and stores vendor actions", async () => {
    const requested: string[] = [];
    const row = bulkFixture[0] as BulkLastDayBar;
    const client = { eod: async (symbol: string) => { requested.push(`eod:${symbol}`); return [row] as EodBar[]; },
      splits: async (symbol: string) => { requested.push(`splits:${symbol}`); return [{ date: row.date, split: "2.000000/1.000000" }] as Split[]; },
      eodBulkLastDay: noBulk, getCallCosts: () => costs(2, 2) };
    const repo = new MemoryPriceRepository();
    const actions: CorporateAction[] = [];
    const result = await runEodhdPrices(client, repo, symbols, { mode: "daily", now: fixtureNow, recordActions: async (rows) => { insertMemoryCorporateActions(actions, rows); } });
    expect(requested).toEqual(["eod:MSFT.US", "splits:MSFT.US", "eod:NVDA.US", "splits:NVDA.US"]);
    expect(result).toMatchObject({ requested: 2, succeeded: 2, failed: 0, barsWritten: 2, callCost: 4 });
    expect(repo.provenance.get("MSFT")).toEqual({ sourceId: "eodhd", vendorSymbol: "MSFT.US", currency: "USD" });
    expect(repo.bars.get("MSFT")?.get(row.date)?.close).toBe(row.close);
    expect(actions).toMatchObject([{ ticker: "MSFT", ratio: 2, sourceId: "eodhd", detectedBy: "vendor" }, { ticker: "NVDA", ratio: 2 }]);
    expect((await runEodhdPrices(client, repo, symbols, { mode: "daily", now: fixtureNow, dryRun: true })).barsWritten).toBe(0);
    expect(repo.runs).toHaveLength(1);
  });

  it("counts an older individual bar as stale after saving it", async () => {
    const row = bulkFixture[0] as EodBar;
    const older = { ...row, date: "2026-08-17" };
    const warning = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      const repo = new MemoryPriceRepository();
      const client = { eod: async (symbol: string) => [symbol === "MSFT.US" ? older : row], splits: async () => [] as Split[], eodBulkLastDay: noBulk, getCallCosts: () => costs(2, 2) };
      const result = await runEodhdPrices(client, repo, symbols, { mode: "daily", now: fixtureNow });
      expect(result).toMatchObject({ requested: 2, succeeded: 1, stale: 1, failed: 0, barsWritten: 2 });
      expect(repo.runs).toMatchObject([{ requested: 2, succeeded: 1, failed: 0 }]);
      expect(repo.bars.get("MSFT")?.get(older.date)?.close).toBe(older.close);
      expect(repo.bars.get("NVDA")?.get(row.date)?.close).toBe(row.close);
      expect(warning).toHaveBeenCalledExactlyOnceWith("WARN stale EODHD prices for 2026-08-18: MSFT\n");
    } finally { warning.mockRestore(); }
  });

  it("judges each listing against the newest bar on its own exchange", async () => {
    const row = bulkFixture[0] as EodBar;
    const listed: PriceSymbol[] = [
      ...symbols,
      { ticker: "SAP", vendorSymbol: "SAP.XETRA", exchange: "XETRA", code: "SAP", currency: "EUR" },
      { ticker: "BMW", vendorSymbol: "BMW.XETRA", exchange: "XETRA", code: "BMW", currency: "EUR" },
    ];
    const run = async (dates: Record<string, string>) => {
      const client = { eod: async (symbol: string) => [{ ...row, date: dates[symbol] ?? row.date }], splits: async () => [] as Split[], eodBulkLastDay: noBulk, getCallCosts: () => costs(4, 4) };
      return runEodhdPrices(client, new MemoryPriceRepository(), listed, { mode: "daily", now: fixtureNow });
    };
    const warning = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      expect(await run({ "SAP.XETRA": "2026-08-17", "BMW.XETRA": "2026-08-17" })).toMatchObject({ requested: 4, succeeded: 4, stale: 0, failed: 0 });
      expect(warning).not.toHaveBeenCalled();
      expect(await run({ "SAP.XETRA": "2026-08-17" })).toMatchObject({ requested: 4, succeeded: 3, stale: 1, failed: 0 });
      expect(warning).toHaveBeenLastCalledWith("WARN stale EODHD prices for 2026-08-18: SAP\n");
      expect(await run({ "SAP.XETRA": "2026-08-14", "BMW.XETRA": "2026-08-17", "NVDA.US": "2026-08-17" })).toMatchObject({ requested: 4, succeeded: 2, stale: 2, failed: 0 });
      expect(warning.mock.calls.slice(-2).map(([message]) => message)).toEqual([
        "WARN stale EODHD prices for 2026-08-18: NVDA\n",
        "WARN stale EODHD prices for 2026-08-17: SAP\n",
      ]);
      expect(await run({ "MSFT.US": "2026-08-17", "NVDA.US": "2026-08-17", "SAP.XETRA": "2026-08-17", "BMW.XETRA": "2026-08-17" })).toMatchObject({ requested: 4, succeeded: 2, stale: 2, failed: 0 });
      expect(warning).toHaveBeenLastCalledWith("WARN stale EODHD prices for 2026-08-18: MSFT, NVDA\n");
    } finally { warning.mockRestore(); }
  });

  it("fails the run only when no symbol has a saved bar", () => {
    expect(priceExitCode({ requested: 3, succeeded: 0, stale: 3 })).toBe(0);
    expect(priceExitCode({ requested: 3, succeeded: 1, stale: 2 })).toBe(0);
    expect(priceExitCode({ requested: 3, succeeded: 0, stale: 0 })).toBe(1);
    expect(priceExitCode({ requested: 0, succeeded: 0, stale: 0 })).toBe(0);
  });

  it("uses bulk prices and splits when an exchange has 100 tracked names", async () => {
    const tracked = Array.from({ length: 100 }, (_, i): PriceSymbol => ({ ticker: `T${i}`, vendorSymbol: `T${i}.US`, exchange: "US", code: `T${i}`, currency: "USD" }));
    const requests: string[] = [];
    const row = bulkFixture[0] as BulkLastDayBar;
    const client = { eod: async () => { throw new Error("individual EOD should not be called"); }, splits: async () => { throw new Error("individual splits should not be called"); },
      eodBulkLastDay: async (_exchange: string, options: { type?: string }) => { requests.push(options.type ?? "eod"); return options.type === "splits" ? [{ code: "T0", exchange: "US", date: row.date, split: "2.000000/1.000000" }] as BulkSplit[] : tracked.map((s) => ({ ...row, code: s.code, date: s.code === "T1" ? "2026-08-17" : row.date })); },
      getCallCosts: () => costs(0, 0, 200) };
    const repo = new MemoryPriceRepository();
    const warning = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      const result = await runEodhdPrices(client as never, repo, tracked, { mode: "daily", now: fixtureNow });
      expect(requests).toEqual(["eod", "splits"]);
      expect(result).toMatchObject({ requested: 100, succeeded: 99, stale: 1, failed: 0, barsWritten: 100, callCost: 200 });
      expect(repo.bars.get("T1")?.get("2026-08-17")?.close).toBe(row.close);
      expect(warning).toHaveBeenCalledExactlyOnceWith("WARN stale EODHD prices for 2026-08-18: T1\n");
    } finally { warning.mockRestore(); }
  });

  it("fetches a symbol missing from the bulk response on its own", async () => {
    const tracked = Array.from({ length: 100 }, (_, i): PriceSymbol => ({ ticker: `T${i}`, vendorSymbol: `T${i}.US`, exchange: "US", code: `T${i}`, currency: "USD" }));
    const row = bulkFixture[0] as BulkLastDayBar;
    const single: string[] = [];
    const client = { eod: async (symbol: string) => { single.push(symbol); return [{ ...row, date: "2026-08-17" } as EodBar]; }, splits: async () => [] as Split[],
      eodBulkLastDay: async (_exchange: string, options: { type?: string }) => options.type === "splits" ? [] : tracked.filter((s) => s.code !== "T7").map((s) => ({ ...row, code: s.code })),
      getCallCosts: () => costs(1, 1, 200) };
    const repo = new MemoryPriceRepository();
    const warning = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      const result = await runEodhdPrices(client as never, repo, tracked, { mode: "daily", now: fixtureNow });
      expect(single).toEqual(["T7.US"]);
      expect(result).toMatchObject({ requested: 100, succeeded: 99, stale: 1, failed: 0 });
      expect(repo.bars.get("T7")?.get("2026-08-17")?.close).toBe(row.close);
      expect(warning).toHaveBeenCalledExactlyOnceWith("WARN stale EODHD prices for 2026-08-18: T7\n");
    } finally { warning.mockRestore(); }
  });

  it("fetches every symbol individually after bulk HTTP 500", async () => {
    const tracked = Array.from({ length: 100 }, (_, i): PriceSymbol => ({ ticker: `T${i}`, vendorSymbol: `T${i}.US`, exchange: "US", code: `T${i}`, currency: "USD" }));
    const row = bulkFixture[0] as EodBar;
    const requested: string[] = [];
    const callCosts = costs();
    const warning = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      const client = { eod: async (symbol: string) => { requested.push(`eod:${symbol}`); callCosts.eod++; return [{ ...row, date: symbol === "T7.US" ? "2026-08-17" : row.date }]; },
        splits: async (symbol: string) => { requested.push(`splits:${symbol}`); callCosts.splits++; return [] as Split[]; },
        eodBulkLastDay: async () => { callCosts["eod-bulk-last-day"] += 100; throw new EodhdHttpError(500, "eod-bulk-last-day"); },
        getCallCosts: () => callCosts };
      const repo = new MemoryPriceRepository();
      const result = await runEodhdPrices(client, repo, tracked, { mode: "daily", now: fixtureNow });
      expect(requested).toEqual(tracked.flatMap((symbol) => [`eod:${symbol.vendorSymbol}`, `splits:${symbol.vendorSymbol}`]));
      expect(result).toMatchObject({ requested: 100, succeeded: 99, stale: 1, failed: 0, barsWritten: 100, callCost: 300 });
      expect(repo.bars.size).toBe(100);
      expect(repo.bars.get("T7")?.get("2026-08-17")?.close).toBe(row.close);
      expect(warning.mock.calls.map(([message]) => message)).toEqual([
        "WARN US: bulk fallback to individual EOD and splits: EODHD eod-bulk-last-day: HTTP 500\n",
        "WARN stale EODHD prices for 2026-08-18: T7\n",
      ]);
    } finally { warning.mockRestore(); }
  });

  it("records only the failed symbol when an individual fallback request fails", async () => {
    const tracked = Array.from({ length: 100 }, (_, i): PriceSymbol => ({ ticker: `T${i}`, vendorSymbol: `T${i}.US`, exchange: "US", code: `T${i}`, currency: "USD" }));
    const row = bulkFixture[0] as EodBar;
    const callCosts = costs();
    const client = { eod: async () => { callCosts.eod++; return [row]; }, splits: async (symbol: string) => {
      callCosts.splits++;
      if (symbol === "T7.US") throw new Error("split unavailable");
      return [] as Split[];
    }, eodBulkLastDay: async () => { callCosts["eod-bulk-last-day"] += 100; throw new EodhdHttpError(500, "eod-bulk-last-day"); }, getCallCosts: () => callCosts };
    const repo = new MemoryPriceRepository();
    const warning = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    try {
      const result = await runEodhdPrices(client, repo, tracked, { mode: "daily", now: fixtureNow });
      expect(result).toMatchObject({ requested: 100, succeeded: 99, failed: 1, barsWritten: 99, callCost: 300 });
      expect(result.failures).toEqual([{ ticker: "T7", reason: "split unavailable" }]);
      expect(repo.bars.has("T7")).toBe(false);
      expect(repo.bars.size).toBe(99);
    } finally { warning.mockRestore(); }
  });

  it("falls back when bulk splits fails and when bulk EOD is empty", async () => {
    const tracked = Array.from({ length: 100 }, (_, i): PriceSymbol => ({ ticker: `T${i}`, vendorSymbol: `T${i}.US`, exchange: "US", code: `T${i}`, currency: "USD" }));
    const row = bulkFixture[0] as BulkLastDayBar;
    for (const [bulkRows, bulkCalls, message] of [
      [tracked.map((symbol) => ({ ...row, code: symbol.code })), 2, "EODHD eod-bulk-last-day: HTTP 500"],
      [[], 1, "empty EODHD bulk response for US"],
    ] as const) {
      const requested: string[] = [];
      const callCosts = costs();
      const client = { eod: async (symbol: string) => { requested.push(symbol); callCosts.eod++; return [row as EodBar]; }, splits: async () => { callCosts.splits++; return [] as Split[]; },
        eodBulkLastDay: async (_exchange: string, options: { type?: string }) => {
          callCosts["eod-bulk-last-day"] += 100;
          if (options.type === "splits") throw new EodhdHttpError(500, "eod-bulk-last-day");
          return bulkRows;
        }, getCallCosts: () => callCosts };
      const warning = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
      try {
        const result = await runEodhdPrices(client as never, new MemoryPriceRepository(), tracked, { mode: "daily", now: fixtureNow });
        expect(requested).toEqual(tracked.map((symbol) => symbol.vendorSymbol));
        expect(result).toMatchObject({ requested: 100, succeeded: 100, failed: 0, callCost: bulkCalls * 100 + 200 });
        expect(warning).toHaveBeenCalledExactlyOnceWith(`WARN US: bulk fallback to individual EOD and splits: ${message}\n`);
      } finally { warning.mockRestore(); }
    }
  });

  it("stops on a fatal bulk error without individual requests", async () => {
    const tracked = Array.from({ length: 100 }, (_, i): PriceSymbol => ({ ticker: `T${i}`, vendorSymbol: `T${i}.US`, exchange: "US", code: `T${i}`, currency: "USD" }));
    const client = { eod: async () => { throw new Error("individual EOD should not be called"); }, splits: async () => [] as Split[],
      eodBulkLastDay: async () => { throw new EodhdHttpError(403, "eod-bulk-last-day"); }, getCallCosts: () => costs(0, 0, 100) };
    await expect(runEodhdPrices(client, new MemoryPriceRepository(), tracked, { mode: "daily", now: fixtureNow })).rejects.toMatchObject({ status: 403 });
  });

  it("backfills history and refuses a shorter replacement", async () => {
    const client = { eod: async () => historyFixture as EodBar[], splits: async () => [] as Split[], eodBulkLastDay: noBulk, getCallCosts: () => costs(1, 1) };
    const repo = new MemoryPriceRepository();
    const first = await runEodhdPrices(client, repo, [symbols[0]], { mode: "backfill" });
    expect(first).toMatchObject({ succeeded: 1, barsWritten: 2, insufficientHistory: ["MSFT"] });
    expect(repo.bars.get("MSFT")?.get("2024-01-02")?.close).toBe(297.04);
    const shortClient = { ...client, eod: async () => [historyFixture[0]] as EodBar[] };
    await expect(runEodhdPrices(shortClient, repo, [symbols[0]], { mode: "backfill" })).resolves.toMatchObject({ failed: 1, barsWritten: 0 });
    expect(repo.bars.get("MSFT")?.size).toBe(2);
  });

  it("records one failed symbol and still writes the next when its splits request fails", async () => {
    const row = bulkFixture[0] as EodBar;
    const repo = new MemoryPriceRepository();
    const result = await runEodhdPrices({ eod: async () => [row], splits: async (symbol: string) => {
      if (symbol === "MSFT.US") throw new Error("splits unavailable");
      return [];
    }, eodBulkLastDay: noBulk, getCallCosts: () => costs(2, 2) }, repo, symbols, { mode: "daily", now: fixtureNow });
    expect(result).toMatchObject({ requested: 2, succeeded: 1, failed: 1 });
    expect(result.failures).toEqual([{ ticker: "MSFT", reason: "splits unavailable" }]);
    expect(repo.bars.has("MSFT")).toBe(false);
    expect(repo.bars.has("NVDA")).toBe(true);
  });

  it("skips an invalid OHLC bar and fails on vendor authorization", async () => {
    const row = bulkFixture[0] as EodBar;
    const client = { eod: async (symbol: string) => [symbol === "MSFT.US" ? { ...row, high: 1, low: 2 } : row],
      splits: async () => [] as Split[], eodBulkLastDay: noBulk, getCallCosts: () => costs(2, 2) };
    const result = await runEodhdPrices(client, new MemoryPriceRepository(), symbols, { mode: "daily", now: fixtureNow });
    expect(result).toMatchObject({ requested: 2, succeeded: 1, failed: 1 });
    expect(result.failures[0]).toMatchObject({ ticker: "MSFT", reason: expect.stringMatching(/invalid raw OHLC/) });
    const denied = { ...client, eod: async () => { throw new EodhdHttpError(403, "eod"); } };
    await expect(runEodhdPrices(denied, new MemoryPriceRepository(), symbols, { mode: "daily", now: fixtureNow })).rejects.toMatchObject({ status: 403 });
  });

  it("resolves exchange collisions by explicit mapping, home hint, then US and continues past unresolved names", async () => {
    const db = { query: async (sql: string) => sql.includes("vendor_symbols")
      ? { rows: [{ ticker: "BMW", vendor_symbols: { eodhd: "BMW.XETRA" } }] }
      : sql.includes("SELECT ticker,exchange") ? { rows: [{ ticker: "CDR", exchange: "WAR" }, { ticker: "BAD", exchange: "LSE" }] }
      : { rows: [
        { vendor_symbol: "BMW.XETRA", code: "BMW", exchange: "XETRA", currency: "EUR" }, { vendor_symbol: "BMW.US", code: "BMW", exchange: "US", currency: "USD" },
        { vendor_symbol: "CDR.WAR", code: "CDR", exchange: "WAR", currency: "PLN" }, { vendor_symbol: "CDR.US", code: "CDR", exchange: "US", currency: "USD" },
        { vendor_symbol: "MSFT.US", code: "MSFT", exchange: "US", currency: "USD" }, { vendor_symbol: "MSFT.XETRA", code: "MSFT", exchange: "XETRA", currency: "EUR" },
        { vendor_symbol: "SAP.XETRA", code: "SAP", exchange: "XETRA", currency: "EUR" },
        { vendor_symbol: "ABC.US", code: "ABC", exchange: "US", currency: "USD" }, { vendor_symbol: "ABC.LSE", code: "ABC", exchange: "LSE", currency: "GBP" },
        { vendor_symbol: "BAD.US", code: "BAD", exchange: "US", currency: "USD" },
      ] } };
    const mapped = await loadEodhdPriceSymbols(db as never, ["BMW", "CDR", "MSFT", "SAP.XETRA", "ABC.US", "ABC.LSE", "BAD", "MISSING"]);
    expect(mapped.symbols.map((s) => s.vendorSymbol)).toEqual(["BMW.XETRA", "CDR.WAR", "MSFT.US", "SAP.XETRA", "ABC.US", "ABC.LSE"]);
    expect(mapped.unmapped).toEqual(["BAD", "MISSING"]);
    const result = await runEodhdPrices({ eod: async () => [bulkFixture[0]], splits: async () => [], eodBulkLastDay: noBulk, getCallCosts: () => costs(3, 3) }, new MemoryPriceRepository(), mapped.symbols, { mode: "daily", now: fixtureNow, unmapped: mapped.unmapped });
    expect(result).toMatchObject({ requested: 8, succeeded: 6, failed: 2 });
    expect(result.failures.map((f) => f.ticker)).toEqual(["BAD", "MISSING"]);
  });
});
