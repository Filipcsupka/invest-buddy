import { beforeEach, expect, it, vi } from "vitest";

const portfolio = vi.fn();
const signals = vi.fn();
const access = vi.fn();
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/data/store", () => {
  const universe = async () => (await import("@/data/scored")).scoredUniverse();
  const find = async (ticker: string) => (await universe()).find((row) => row.instrument.ticker === ticker.toUpperCase());
  return {
    latestPortfolio: () => portfolio(),
    instrumentForTicker: async (ticker: string) => (await find(ticker))?.instrument ?? null,
    scoreForTicker: async (ticker: string) => { const row = await find(ticker); return { rows: row ?? null, sample: false, lastUpdated: row?.result.asOf ?? null, stale: false }; },
    instrumentUniverse: async () => (await universe()).map((row) => row.instrument),
    brokerSymbolsForOwner: async () => ({}),
  };
});
vi.mock("@/data/held-signals", () => ({ currentSignals: (...args: unknown[]) => signals(...args) }));
vi.mock("../../owner/data/access", () => ({ requireCompanyDataAccess: (ticker: string) => access(ticker) }));
import { scoredUniverse } from "@/data/scored";
import { heldSignal } from "./held-signal";
import CompanyLayout from "./layout";
import { generateMetadata } from "./page";

const params = (ticker: string) => ({ params: Promise.resolve({ locale: "en", ticker }) });
const signal = { symbol: "NVDA", action: "ADD", ruleHits: [], reasons: [] };

beforeEach(() => {
  vi.clearAllMocks();
  access.mockResolvedValue(undefined);
  portfolio.mockResolvedValue({ weights: [{ symbol: "nvda", weightPercent: 3 }, { symbol: "AMD", weightPercent: 0 }] });
  signals.mockResolvedValue([signal]);
});

it("resolves a held ticker with its current signal", async () => {
  expect(await heldSignal("NVDA", "2026-11-02")).toEqual({ held: true, signal });
  expect(signals).toHaveBeenCalledWith("2026-11-02", ["NVDA"], ["NVDA"]);
});

it("treats a zero weight or a missing portfolio as not held", async () => {
  expect((await heldSignal("AMD", "2026-11-02")).held).toBe(false);
  expect(signals).toHaveBeenLastCalledWith("2026-11-02", ["AMD"], []);
  portfolio.mockResolvedValue(null);
  expect((await heldSignal("NVDA", "2026-11-02")).held).toBe(false);
});

it("reads no signal for a ticker without a scored session", async () => {
  expect(await heldSignal("NVDA", null)).toEqual({ held: true, signal: undefined });
  expect(signals).not.toHaveBeenCalled();
});

it("asks for the same ticker and session from the layout and the metadata", async () => {
  const asOf = (await scoredUniverse()).find((row) => row.instrument.ticker === "NVDA")!.result.asOf;
  await CompanyLayout({ children: null, ...params("nvda") });
  await generateMetadata(params("nvda"));
  expect(signals).toHaveBeenCalledTimes(2);
  expect(signals.mock.calls[0]).toEqual([asOf, ["NVDA"], ["NVDA"]]);
  expect(signals.mock.calls[1]).toEqual(signals.mock.calls[0]);
});

it("reads neither portfolio nor signal when access is denied", async () => {
  access.mockRejectedValue(new Error("NEXT_HTTP_ERROR_FALLBACK;404"));
  await expect(generateMetadata(params("NVDA"))).rejects.toThrow("404");
  expect(portfolio).not.toHaveBeenCalled();
  expect(signals).not.toHaveBeenCalled();
});
