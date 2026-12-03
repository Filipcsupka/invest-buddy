import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
const enabled = vi.fn();
const ideas = vi.fn();
const portfolio = vi.fn();
// Admin is the owner only (a session user id in OWNER_USER_IDS); AUTH off no longer makes every visitor admin.
const owner = vi.hoisted(() => ({ on: false }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/viewer/get-viewer", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/viewer/get-viewer")>();
  return { ...real, getViewer: async () => real.resolveViewer(undefined, null, owner.on) };
});
vi.mock("@/data/ideas-store", () => ({ ideasEnabled: () => enabled(), latestIdeas: () => ideas() }));
vi.mock("@/data/store", () => ({ latestPortfolio: () => portfolio(), latestScores: async () => ({ rows: [], lastUpdated: null }), brokerSymbolsForOwner: async () => ({}) }));
vi.mock("@/data/held-signals", () => ({ currentSignals: async () => [] }));
import Ideas from "./page";
import { sampleIdeas } from "@/ideas/fixtures";

const originalMode = process.env.DATA_MODE;
const originalAdvice = process.env.ADVICE_OUTPUT;
afterEach(() => { enabled.mockReset(); ideas.mockReset(); portfolio.mockReset(); process.env.DATA_MODE = originalMode; if (originalAdvice === undefined) delete process.env.ADVICE_OUTPUT; else process.env.ADVICE_OUTPUT = originalAdvice; });

it.each(["en", "sk"])("shows an empty live idea list without fixture labels (%s)", async (locale) => {
  process.env.DATA_MODE = "db";
  process.env.ADVICE_OUTPUT = "on";
  enabled.mockReturnValue(true);
  ideas.mockResolvedValue({ rows: [], sample: false });
  portfolio.mockResolvedValue(null);
  const html = renderToStaticMarkup(await Ideas({ params: Promise.resolve({ locale }) }));
  expect(html).not.toMatch(/SAMPLE DATA|UKÁŽKOVÉ ÚDAJE/);
  expect(html).toContain(locale === "en" ? "No ideas yet" : "Zatiaľ žiadne nápady");
});

it.each(["en", "sk"])("marks a held stock next to its public Buy signal (%s)", async (locale) => {
  process.env.ADVICE_OUTPUT = "on";
  enabled.mockReturnValue(true);
  ideas.mockResolvedValue({ rows: sampleIdeas.slice(0, 1), sample: false });
  portfolio.mockResolvedValue({ weights: [{ symbol: "NVDA", weightPercent: 10 }] });
  const html = renderToStaticMarkup(await Ideas({ params: Promise.resolve({ locale }) }));
  expect(html).toContain(locale === "en" ? "NVDA - Buy - 1/3" : "NVDA - Kúpiť - 1/3");
  expect(html).toContain(locale === "en" ? "In portfolio" : "V portfóliu");
});

it.each(["en", "sk"])("hides %s ideas while ADVICE_OUTPUT is off", async (locale) => {
  process.env.ADVICE_OUTPUT = "off";
  enabled.mockReturnValue(true);
  await expect(Ideas({ params: Promise.resolve({ locale }) })).rejects.toThrow(/404|NOT_FOUND/);
  expect(ideas).not.toHaveBeenCalled();
});

it("gives a free viewer a lock card without the idea cards, and an admin the cards with a Paid badge", async () => {
  const saved = { AUTH: process.env.AUTH, PAYWALL: process.env.PAYWALL };
  process.env.ADVICE_OUTPUT = "on";
  enabled.mockReturnValue(true);
  ideas.mockResolvedValue({ rows: sampleIdeas.slice(0, 1), sample: false });
  try {
    process.env.AUTH = "on";
    process.env.PAYWALL = "on";
    const free = renderToStaticMarkup(await Ideas({ params: Promise.resolve({ locale: "en" }) }));
    expect(free).toContain('data-tier-lock="ideas-list"');
    expect(free).not.toContain("Buy - 1/3");
    owner.on = true;
    const admin = renderToStaticMarkup(await Ideas({ params: Promise.resolve({ locale: "en" }) }));
    expect(admin).toContain('data-tier-badge="ideas-list"');
    expect(admin).toContain("Buy - 1/3");
  } finally {
    owner.on = false;
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});

it("keeps /ideas a 404 for admin while ADVICE_OUTPUT is off", async () => {
  delete process.env.AUTH;
  process.env.ADVICE_OUTPUT = "off";
  enabled.mockReturnValue(true);
  await expect(Ideas({ params: Promise.resolve({ locale: "en" }) })).rejects.toThrow(/404|NOT_FOUND/);
});

it.each(["en", "sk"])("keeps owner EUR amounts off the public %s ideas list", async (locale) => {
  process.env.ADVICE_OUTPUT = "on";
  enabled.mockReturnValue(true);
  ideas.mockResolvedValue({ rows: sampleIdeas.slice(0, 1), sample: false });
  const html = renderToStaticMarkup(await Ideas({ params: Promise.resolve({ locale }) }));
  expect(html).not.toMatch(/EUR|€|Amount now|Suma teraz/);
  expect(html).toContain(locale === "en" ? "Buy - 1/3" : "Kúpiť - 1/3");
});
