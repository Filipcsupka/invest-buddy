import { expect, it, vi } from "vitest";

const stored = vi.fn(async (tickers: readonly string[]) => new Map(tickers.map((ticker) => [ticker, 1e9])));
vi.mock("@/db/sec-revenue", () => ({ latestAnnualRevenues: (tickers: readonly string[]) => stored(tickers) }));
import { annualRevenues } from "./annual-revenue";

it("reads stored SEC revenue outside fixture mode", async () => {
  expect(await annualRevenues(["NVDA", "AMD"], { DATA_MODE: "db" })).toEqual(new Map([["NVDA", 1e9], ["AMD", 1e9]]));
  expect(stored).toHaveBeenCalledExactlyOnceWith(["NVDA", "AMD"]);
});

it("has no revenue and reads no database in fixture mode", async () => {
  stored.mockClear();
  expect(await annualRevenues(["NVDA"], { DATA_MODE: "fixture" })).toEqual(new Map());
  expect(stored).not.toHaveBeenCalled();
});
