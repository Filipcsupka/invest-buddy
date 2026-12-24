import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/viewer/viewer";

// The viewer of each render: owner, Plus customer or free customer.
const who = vi.hoisted(() => ({ viewer: null as Viewer | null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/viewer/get-viewer", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/viewer/get-viewer")>();
  return { ...real, getViewer: async () => who.viewer ?? real.resolveViewer() };
});
// Spy on the loader so a test can assert it is never called for a viewer without vendor-backed data.
const loader = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/data/shortlist", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/data/shortlist")>();
  return { ...real, latestShortlist: async () => { loader.calls++; return real.latestShortlist(); } };
});
import Scanner from "./page";
import Dashboard from "../dashboard/page";

const owner: Viewer = { tier: "admin", preview: false, owner: true, userId: null };
const plus: Viewer = { tier: "paid", preview: false, owner: false, userId: "u1", plan: "plus" };
const free: Viewer = { tier: "free", preview: false, owner: false, userId: "u2", plan: "free" };
const trial: Viewer = { tier: "paid", preview: false, owner: false, userId: "u3", plan: "trial" };
// PAYWALL off: anonymous visitors resolve to the "paid" soft tier without a plan.
const anonymous: Viewer = { tier: "paid", preview: false };
const scanner = async (locale = "en") => renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({}) }));
const dashboard = async (locale = "en") => renderToStaticMarkup(await Dashboard({ params: Promise.resolve({ locale }) }));

describe("shortlist visibility", () => {
  it("shows the stock identity line in the scanner table", async () => {
    who.viewer = owner;
    const html = await scanner("en");
    expect(html).toContain('class="instrument-identity"');
    expect(html).toContain("ISIN unavailable");
  });
  const saved = { PAYWALL: process.env.PAYWALL, DATA_MODE: process.env.DATA_MODE, SHORTLIST_VIEW: process.env.SHORTLIST_VIEW };
  beforeEach(() => { process.env.PAYWALL = "on"; process.env.DATA_MODE = "fixture"; delete process.env.SHORTLIST_VIEW; loader.calls = 0; });
  afterEach(() => {
    who.viewer = null;
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  });

  it.each([["owner", owner], ["Plus", plus], ["trial", trial]] as const)("shows the ranked, grouped shortlist to the %s viewer", async (_, viewer) => {
    who.viewer = viewer;
    const en = await scanner();
    expect(en).toContain('data-shortlist="top"');
    expect(en).toContain("Highest ranked by the rules");
    expect(en).toContain('data-shortlist="full"');
    expect(en).toContain("Shortlist");
    expect(en).toContain("Sector concentration in this list");
    expect(en).toContain("Company score");
    expect(en).toContain("Technical score");
    expect(en).not.toContain('data-tier-lock="scanner-shortlist"');
    // The top picks come before the scanner groups, and the full shortlist and Setup met list are collapsed below them.
    expect(en.indexOf('data-shortlist="top"')).toBeLessThan(en.indexOf("scanner-group-"));
    expect(en).toMatch(/<details[^>]*data-collapsed="shortlist"/);
    expect(en).toMatch(/<details[^>]*data-collapsed="setup"/);
    expect(en).not.toMatch(/<details[^>]*data-collapsed="[^"]*"[^>]*open/);
    const sk = await scanner("sk");
    expect(sk).toContain("Užší výber");
    expect(sk).toContain("Najvyššie umiestnené akcie podľa pravidiel");
    expect(await dashboard()).not.toContain("data-shortlist=");
  });

  it("shows the model portfolio lens: whole percents for customers, exact weights for the owner", async () => {
    who.viewer = plus;
    const customer = (await scanner()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(customer).toContain("Model portfolio: 50% AI and semiconductors and 50% Cloud and software.");
    expect(customer).toContain("From the public model portfolio of");
    expect(customer).toContain("Over 25% model portfolio cap");
    who.viewer = owner;
    const own = (await scanner()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(own).toContain("Model portfolio: 50.0% AI and semiconductors and 50.0% Cloud and software.");
    expect(own).toContain("From the stored IBKR snapshot of");
  });

  it("gives an anonymous visitor the lock card while PAYWALL is off, without loading the shortlist", async () => {
    process.env.PAYWALL = "off";
    who.viewer = anonymous;
    const html = await scanner();
    expect(html).toContain('data-tier-lock="scanner-shortlist"');
    expect(html).not.toContain("data-shortlist=");
    expect(await dashboard()).not.toContain("data-tier-lock");
    expect(loader.calls).toBe(0);
  });

  it("gives a free viewer the lock card and none of the shortlist rows", async () => {
    who.viewer = free;
    const html = await scanner();
    expect(html).toContain('data-tier-lock="scanner-shortlist"');
    expect(html).not.toContain("data-shortlist=");
    expect(html).not.toContain("Order decided by");
    expect(await dashboard()).not.toContain("data-tier-lock");
    expect(loader.calls).toBe(0);
  });

  it("hides the block for everyone when SHORTLIST_VIEW is off", async () => {
    process.env.SHORTLIST_VIEW = "off";
    for (const viewer of [owner, plus, free]) {
      who.viewer = viewer;
      const html = await scanner();
      expect(html).not.toContain("data-shortlist=");
      expect(html).not.toContain("scanner-shortlist");
    }
  });

  it("uses no action wording, no amounts and no vendor name", async () => {
    who.viewer = plus;
    for (const locale of ["en", "sk"]) {
      const markup = await scanner(locale);
      const start = markup.indexOf(locale === "en" ? "Highest ranked by the rules" : "Najvyššie umiestnené akcie podľa pravidiel");
      const end = markup.indexOf(`aria-label="${locale === "en" ? "Tickers by current verdict" : "Akcie podľa aktuálneho vyhodnotenia"}"`, start);
      const block = markup.slice(start, end).replace(/<[^>]+>/g, " ");
      expect(block).not.toMatch(/\b(buy|sell|hold|you should|recommend\w*|kúpiť|predať|odporúč\w*)\b/i);
      expect(block).not.toMatch(/EUR|€/);
      expect(block).not.toMatch(/EODHD|Alpha Vantage|Twelve Data/i);
    }
  });
});
