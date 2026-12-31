import { afterEach, describe, expect, it, vi } from "vitest";

const universe = vi.fn();
vi.mock("@/data/store", () => ({ instrumentUniverse: () => universe() }));

import { searchTickers } from "./search-tickers";

afterEach(() => {
  vi.unstubAllEnvs();
  universe.mockReset();
});

describe("searchTickers", () => {
  it("does not read or return the stored universe for a viewer without stock access", async () => {
    vi.stubEnv("DATA_MODE", "db");
    expect(await searchTickers("en", { tier: "free", preview: false })).toEqual([]);
    expect(await searchTickers("en", { tier: "admin", preview: true, owner: true })).toEqual([]);
    expect(universe).not.toHaveBeenCalled();
  });
  it("returns only ticker, name and localized link for a viewer with stock access", async () => {
    vi.stubEnv("DATA_MODE", "db");
    universe.mockResolvedValue([{ ticker: "BRK.B", name: "Berkshire Hathaway Inc.", sector: "Growth", tier: 1, source: "guide" }]);
    expect(await searchTickers("sk", { tier: "admin", preview: false, owner: true })).toEqual([{ ticker: "BRK.B", name: "Berkshire Hathaway Inc.", href: "/sk/company/BRK.B" }]);
    expect(await searchTickers("en", { tier: "paid", preview: false, userId: "u1", plan: "plus" })).toHaveLength(1);
  });
});
