import { renderToStaticMarkup } from "react-dom/server";
// These content tests render through an entitled owner session; access denial is tested separately.
vi.mock("@/viewer/get-viewer", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/viewer/get-viewer")>(),
  getViewer: async () => ({ tier: "admin", preview: false, owner: true, userId: "owner" }),
}));

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const shares = vi.fn();
vi.mock("@/data/flag-facts", () => ({ latestShareCounts: (tickers: string[]) => shares(tickers), storedShareCounts: async () => [] }));
import Scanner from "./page";

const env = { PAYWALL: process.env.PAYWALL, DATA_MODE: process.env.DATA_MODE };
beforeEach(() => { process.env.PAYWALL = "on"; process.env.DATA_MODE = "fixture"; });
afterEach(() => {
  for (const [key, value] of Object.entries(env)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  shares.mockReset();
});
const render = async (locale: string, query: Record<string, string> = {}) => renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) }));
const rowCount = (html: string) => [...html.matchAll(/<tbody>(.*?)<\/tbody>/g)]
  .flatMap((match) => match[1].split("</tr>").filter((row) => row.includes("data-state="))).length;

describe("scanner floor page", () => {
  it.each([
    ["en", /(\d+) of (\d+) tickers, floor applied/, "Remove the floor", "no data", /\d+ tickers? (is|are) below the floor/],
    ["sk", /(\d+) z (\d+) akcií, filter likvidity je zapnutý/, "Vypnúť filter likvidity", "bez údajov", /Filter skryl \d+ akci(?:u|e|í), ktor(?:á|é) nespĺňa(?:jú)? jeho podmienky/],
  ])("hides tickers below the market cap floor by default and links to remove it, %s", async (locale, line, remove, noData, hidden) => {
    shares.mockImplementation(async (tickers: string[]) => Object.fromEntries(tickers.map((t) => [t, 1_000])));
    const html = await render(locale);
    const [, count, total] = html.match(line) ?? [];
    expect(Number(total)).toBeGreaterThan(Number(count));
    expect(rowCount(html)).toBe(Number(count));
    expect(html).toContain(remove);
    expect(html).toContain(`href="/${locale}/stocks?floor=off"`);
    expect(html).toMatch(hidden);
    expect(html).not.toContain(`>${noData}</span>`);

    const off = await render(locale, { floor: "off" });
    const offNext = await render(locale, { floor: "off", page: "2" });
    expect(rowCount(off)).toBe(20);
    expect(rowCount(off) + rowCount(offNext)).toBe(Number(total));
    expect(off).toContain('name="floor" value="off"');
    expect(off).toContain(`href="/${locale}/stocks"`);
    expect(off).not.toContain(remove);
  });

  it("marks tickers without a stored share count instead of hiding them, EN and SK", async () => {
    shares.mockResolvedValue({});
    const en = await render("en");
    expect(en).toContain(">no data<");
    expect(en).toMatch(/id="scanner-results"[\s\S]*href="\/en\/company\/[A-Z]+"/);
    expect(en).toMatch(/(\d+) of \1 tickers, floor applied/);
    expect(await render("sk")).toContain(">bez údajov<");
  });

  it("is visible with the paywall flag off", async () => {
    process.env.PAYWALL = "off";
    shares.mockResolvedValue({});
    expect(await render("en")).toMatch(/id="scanner-results"[\s\S]*href="\/en\/company\/[A-Z]+"/);
  });
});
