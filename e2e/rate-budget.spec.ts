import { expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";

const PAGE_ALLOWANCE = 20;
let server: ChildProcess;
let origin: string;

async function freePort(): Promise<number> {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const address = probe.address();
  probe.close();
  await once(probe, "close");
  return typeof address === "object" && address ? address.port : 0;
}

test.describe.configure({ mode: "default" });

test.beforeAll(async ({ request }) => {
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [".next/standalone/server.js"], {
    stdio: "ignore",
    env: { ...process.env, DATA_MODE: "fixture", NODE_ENV: "production", DATABASE_URL: "", HOSTNAME: "127.0.0.1", PORT: String(port), RATE_LIMIT: "on", RATE_LIMIT_PAGES_PER_MIN: String(PAGE_ALLOWANCE) },
  });
  await expect.poll(() => request.get(`${origin}/favicon.svg`).then((response) => response.status(), () => 0), { timeout: 30_000 }).toBe(200);
});

test.afterAll(() => { server.kill(); });

function record(page: Page) {
  const seen: { type: string; path: string; status: number; prefetch: boolean }[] = [];
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (!/^\/en(\/|$)/.test(url.pathname)) return;
    const request = response.request();
    seen.push({ type: request.resourceType(), path: url.pathname, status: response.status(), prefetch: request.headers()["next-router-prefetch"] !== undefined });
  });
  return seen;
}

test.describe("prefetch intent across navigations", () => {
  const target = "/en/pricing";
  const link = (page: Page, path: string) => page.locator(`nav a[href="${path}"]`).first();
  const prefetches = (seen: ReturnType<typeof record>) => seen.filter((entry) => entry.prefetch && entry.path === target).length;
  const expirePrefetches = (page: Page) => page.evaluate(() => { const now = Date.now.bind(Date); const offset = 24 * 3_600_000; Date.now = () => now() + offset; });

  test("prefetches again after A to B to A with no hover on B", async ({ page }) => {
    const seen = record(page);
    await page.goto("/en/dashboard");
    await link(page, target).hover();
    await expect.poll(() => prefetches(seen), { timeout: 15_000 }).toBeGreaterThan(0);
    await link(page, "/en/methodology").evaluate((element: HTMLAnchorElement) => element.click());
    await page.waitForURL("**/en/methodology");
    await page.mouse.move(0, 0);
    await page.goBack();
    await page.waitForURL("**/en/dashboard");
    await expirePrefetches(page);
    seen.length = 0;
    await link(page, target).hover();
    await expect.poll(() => prefetches(seen), { timeout: 15_000 }).toBeGreaterThan(0);
  });

  test("prefetches again after a query-only navigation", async ({ page }) => {
    const seen = record(page);
    await page.goto("/en/heatmap");
    await link(page, target).hover();
    await expect.poll(() => prefetches(seen), { timeout: 15_000 }).toBeGreaterThan(0);
    await page.mouse.move(0, 0);
    await page.locator('a[href="/en/heatmap?metric=3m"]').first().evaluate((element: HTMLAnchorElement) => element.click());
    await page.waitForURL("**/en/heatmap?metric=3m");
    await expirePrefetches(page);
    seen.length = 0;
    await link(page, target).hover();
    await expect.poll(() => prefetches(seen), { timeout: 15_000 }).toBeGreaterThan(0);
  });

  for (const [name, start, next] of [["page", "/en/heatmap", "/en/stocks"], ["query-only", "/en/heatmap", "/en/heatmap?metric=3m"]] as const) {
    test(`a focused link stops prefetching after a ${name} navigation`, async ({ page }) => {
      const seen = record(page);
      await page.goto(start);
      await link(page, target).focus();
      await expect.poll(() => prefetches(seen), { timeout: 15_000 }).toBeGreaterThan(0);
      await expirePrefetches(page);
      seen.length = 0;
      await page.locator(`a[href="${next}"]`).first().evaluate((element: HTMLAnchorElement) => element.click());
      await page.waitForURL(`**${next}`);
      await page.waitForTimeout(500);
      await expect(link(page, target)).toBeFocused();
      expect(prefetches(seen)).toBe(0);
    });
  }
});

test.describe("hover, click and fallback under a small page allowance", () => {
  test("prefetches each address once per page and serves the click without a 429", async ({ browser }) => {
    const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.1" } });
    const page = await context.newPage();
    const seen = record(page);
    await page.goto(`${origin}/en/plus-preview?page=stocks`);
    const paths = ["/en/dashboard", "/en/methodology", "/en/pricing"];
    const link = (path: string) => page.locator(`nav a[href="${path}"]`).first();
    const prefetches = () => paths.map((path) => seen.filter((entry) => entry.prefetch && entry.path === path).length);
    for (const [index, path] of paths.entries()) {
      await link(path).hover();
      await expect.poll(() => prefetches()[index]).toBe(2);
    }
    for (let round = 0; round < 5; round += 1) for (const path of paths) await link(path).hover();
    await page.waitForTimeout(500);
    expect(prefetches()).toEqual([2, 2, 2]);
    await link("/en/methodology").click();
    await page.waitForURL(`${origin}/en/methodology`);
    await expect(page.getByRole("heading", { level: 1, name: "Methodology" })).toBeVisible();
    expect(seen.filter((entry) => entry.status === 429)).toEqual([]);
    expect(seen.filter((entry) => entry.type === "document")).toHaveLength(1);
    await context.close();
  });

  test("falls back to a served document when the router budget is spent", async ({ browser }) => {
    const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.2" } });
    const page = await context.newPage();
    const seen = record(page);
    await page.goto(`${origin}/en/plus-preview?page=stocks`);
    const served = await page.evaluate(async (limit) => {
      let count = 0;
      while (count < limit && (await fetch("/en/legal/terms")).status === 200) count += 1;
      return count;
    }, PAGE_ALLOWANCE * 2);
    expect(served).toBeGreaterThanOrEqual(PAGE_ALLOWANCE - 1);
    expect(served).toBeLessThan(PAGE_ALLOWANCE * 2);
    seen.length = 0;
    await page.locator('nav a[href="/en/methodology"]').first().click();
    await page.waitForURL(`${origin}/en/methodology`);
    await expect(page.getByRole("heading", { level: 1, name: "Methodology" })).toBeVisible();
    expect(seen.some((entry) => entry.type === "fetch" && entry.status === 429)).toBe(true);
    expect(seen.filter((entry) => entry.type === "document").map((entry) => [entry.path, entry.status])).toEqual([["/en/methodology", 200]]);
    await context.close();
  });

  test("serves the click after a mixed burst of documents and speculative fetches", async ({ browser }) => {
    const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.3" } });
    const page = await context.newPage();
    const seen = record(page);
    for (const path of ["/en/pricing", "/en/dashboard", "/en/legal/terms", "/en/plus-preview?page=stocks"]) expect((await page.goto(`${origin}${path}`))?.status()).toBe(200);
    const served = await page.evaluate(async (limit) => {
      let count = 0;
      while (count < limit && (await fetch("/en/legal/terms")).status === 200) count += 1;
      return count;
    }, PAGE_ALLOWANCE * 2);
    expect(served).toBeGreaterThanOrEqual(PAGE_ALLOWANCE - 4);
    expect(served).toBeLessThan(PAGE_ALLOWANCE);
    await page.locator('nav a[href="/en/pricing"]').first().hover();
    seen.length = 0;
    await page.locator('nav a[href="/en/methodology"]').first().click();
    await page.waitForURL(`${origin}/en/methodology`);
    await expect(page.getByRole("heading", { level: 1, name: "Methodology" })).toBeVisible();
    expect(seen.filter((entry) => entry.type === "document").map((entry) => [entry.path, entry.status])).toEqual([["/en/methodology", 200]]);
    await context.close();
  });
});
