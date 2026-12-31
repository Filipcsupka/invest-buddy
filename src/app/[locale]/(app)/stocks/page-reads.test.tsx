import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const who = vi.hoisted(() => ({ owner: true }));
const reads = vi.hoisted(() => ({ streaks: 0 }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/viewer/get-viewer", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/viewer/get-viewer")>();
  return { ...real, getViewer: async () => real.resolveViewer(undefined, null, who.owner) };
});
vi.mock("@/db/rules-streak", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/db/rules-streak")>();
  return { ...real, ruleStreaks: async () => { reads.streaks++; return { NVDA: { met: ["earnings"], sinceDays: 4, atLeast: false, gained: ["earnings"], lost: [] } }; } };
});
import Scanner from "./page";

const saved = { mode: process.env.DATA_MODE, paywall: process.env.PAYWALL };
const render = async () => renderToStaticMarkup(await Scanner({ params: Promise.resolve({ locale: "en" }), searchParams: Promise.resolve({ q: "NVDA" }) }));

beforeEach(() => { reads.streaks = 0; process.env.DATA_MODE = "fixture"; process.env.PAYWALL = "on"; });
afterEach(() => {
  who.owner = true;
  if (saved.mode === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = saved.mode;
  if (saved.paywall === undefined) delete process.env.PAYWALL; else process.env.PAYWALL = saved.paywall;
});

it("reads no rule streaks for a free viewer", async () => {
  who.owner = false;
  const markup = await render();
  expect(markup).toContain('href="/en/company/NVDA"');
  expect(reads.streaks).toBe(0);
});

it("reads rule streaks once for a viewer who sees them", async () => {
  await render();
  expect(reads.streaks).toBe(1);
});
