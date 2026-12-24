import { afterEach, expect, it, vi } from "vitest";

const universe = vi.fn();
const viewer = vi.hoisted(() => ({ current: { tier: "free", preview: false } as Record<string, unknown>, fail: false, session: false }));
vi.mock("@/data/store", () => ({ instrumentUniverse: () => universe() }));
vi.mock("@/viewer/get-viewer", async () => ({
  ...(await vi.importActual<typeof import("@/viewer/viewer")>("@/viewer/viewer")),
  viewerFromHeaders: async (headers: Headers) => {
    if (viewer.fail) throw new Error("db down");
    if (!viewer.session) return viewer.current;
    const { resolveViewer } = await vi.importActual<typeof import("@/viewer/viewer")>("@/viewer/viewer");
    const cookie = headers.get("cookie") ?? "";
    if (cookie.includes("ib_session=owner")) return { ...resolveViewer({ AUTH: true, PAYWALL: true }, headers.get("x-tier-preview"), true), userId: "1" };
    if (cookie.includes("ib_session=plus")) return { tier: "paid", preview: false, owner: false, userId: "3", plan: "plus" };
    return resolveViewer({ AUTH: true, PAYWALL: true });
  },
}));
import { GET } from "./route";

afterEach(() => {
  vi.unstubAllEnvs();
  universe.mockReset();
  viewer.current = { tier: "free", preview: false };
  viewer.fail = false;
  viewer.session = false;
});

const ask = (query = "") => GET(new Request(`https://example.com/api/search${query}`));
const row = { ticker: "NVDA", name: "NVIDIA Corporation", sector: "Growth", tier: 1, source: "guide" };

it.each([
  ["a visitor", { tier: "free", preview: false }],
  ["a free account", { tier: "free", preview: false, owner: false, userId: "6", plan: "free" }],
  ["a Passive account", { tier: "free", preview: false, owner: false, userId: "5", plan: "passive" }],
  ["the owner in free preview", { tier: "admin", preview: true, owner: true, userId: "1" }],
])("returns no ticker and reads no universe for %s", async (_name, who) => {
  vi.stubEnv("DATA_MODE", "db");
  viewer.current = who;
  const response = await ask("?locale=en");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ tickers: [] });
  expect(universe).not.toHaveBeenCalled();
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("vary")).toBe("Cookie");
  expect(response.headers.get("x-robots-tag")).toBe("noindex");
});

it.each([
  ["the owner", { tier: "admin", preview: false, owner: true, userId: "1" }],
  ["a Plus account", { tier: "paid", preview: false, owner: false, userId: "3", plan: "plus" }],
  ["a trial account", { tier: "paid", preview: false, owner: false, userId: "4", plan: "trial" }],
])("returns ticker, name and localized link for %s, never cached", async (_name, who) => {
  vi.stubEnv("DATA_MODE", "db");
  viewer.current = who;
  universe.mockResolvedValue([row]);
  const response = await ask("?locale=sk");
  expect(await response.json()).toEqual({ tickers: [{ ticker: "NVDA", name: "NVIDIA Corporation", href: "/sk/company/NVDA" }] });
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});

it("answers the owner's free preview like a visitor, from the request alone", async () => {
  vi.stubEnv("DATA_MODE", "db");
  viewer.session = true;
  universe.mockResolvedValue([row]);
  const as = (who: string, query: string, extra: Record<string, string> = {}) => GET(new Request(`https://example.com/api/search${query}`, { headers: { cookie: `__Host-ib_session=${who}`, ...extra } }));
  const tickers = async (response: Response) => (await response.json()).tickers.length;
  expect(await tickers(await as("owner", "?locale=en&view=free"))).toBe(0);
  expect(universe).not.toHaveBeenCalled();
  expect(await tickers(await as("owner", "?locale=en"))).toBe(1);
  expect(await tickers(await as("owner", "?locale=en&view=paid"))).toBe(1);
  expect(await tickers(await as("owner", "?locale=en", { "x-tier-preview": "free" }))).toBe(1);
  expect(await tickers(await as("plus", "?locale=en&view=free", { "x-tier-preview": "free" }))).toBe(1);
  expect(await tickers(await as("none", "?locale=en&view=free"))).toBe(0);
});

it("falls back to English links for a missing or unknown locale", async () => {
  vi.stubEnv("DATA_MODE", "db");
  viewer.current = { tier: "admin", preview: false, owner: true, userId: "1" };
  universe.mockResolvedValue([row]);
  for (const query of ["", "?locale=xx", "?locale=../sk"]) expect((await (await ask(query)).json()).tickers[0].href, query).toBe("/en/company/NVDA");
});

it("answers 503 with an empty private body when the viewer cannot be read", async () => {
  viewer.fail = true;
  const response = await ask("?locale=en");
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ tickers: [] });
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});
