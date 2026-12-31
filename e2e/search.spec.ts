import { expect, test, type Page } from "@playwright/test";

const trigger = (page: Page) => page.locator('button[aria-haspopup="dialog"][aria-keyshortcuts]');
const menu = (page: Page) => page.locator("button.menu-toggle");
const focused = (page: Page) => page.evaluate(() => document.activeElement?.tagName ?? null);

for (const path of ["/en/dashboard", "/en/pricing", "/sk/dashboard"]) {
  test(`Escape closes the search dialog, leaves the open menu and returns focus to the search button at 390 px (${path})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await menu(page).click();
    await expect(menu(page)).toHaveAttribute("aria-expanded", "true");
    await trigger(page).click();
    await expect(page.getByRole("combobox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(menu(page)).toHaveAttribute("aria-expanded", "true");
    await expect(trigger(page)).toBeVisible();
    await expect(trigger(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveAttribute("aria-expanded", "false");
  });

  test(`search opened by shortcut with the menu collapsed returns focus to the menu button at 390 px (${path})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(menu(page)).toHaveAttribute("aria-expanded", "false");
    await expect(trigger(page)).toBeHidden();
    await expect(page.locator("header .menu-toggle")).toBeVisible();
    await page.locator("body").press("/");
    await expect(page.getByRole("combobox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(menu(page)).toBeFocused();
    expect(await focused(page)).toBe("BUTTON");
  });
}

test("Escape returns focus to the search button at 1440 px", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/dashboard");
  await trigger(page).click();
  await expect(page.getByRole("combobox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger(page)).toBeFocused();
});

test("search asks for tickers on every opening and carries the free preview of the page", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/api/search") asked.push(url.search);
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/dashboard?view=free");
  for (const opening of [1, 2]) {
    await trigger(page).click();
    await page.getByRole("combobox").fill("NVDA");
    await expect(page.getByRole("option").filter({ hasText: "NVDA" })).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    expect(asked).toHaveLength(opening);
  }
  expect(asked).toEqual(["?locale=en&view=free", "?locale=en&view=free"]);
  await page.goto("/sk/dashboard");
  await trigger(page).click();
  await page.getByRole("combobox").fill("NVDA");
  await expect(page.getByRole("option").filter({ hasText: "NVDA" })).toHaveCount(1);
  expect(asked.at(-1)).toBe("?locale=sk");
});

test("an open search drops its tickers and asks again when the window regains focus, the page becomes visible or the preview of the URL changes", async ({ page }) => {
  const asked: string[] = [];
  let hold: Promise<void> | null = null;
  await page.route("**/api/search?**", async (route) => {
    asked.push(new URL(route.request().url()).search);
    await hold;
    await route.continue();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/en/dashboard");
  await trigger(page).click();
  await page.getByRole("combobox").fill("NVDA");
  const option = page.getByRole("option").filter({ hasText: "NVDA" });
  await expect(option).toHaveCount(1);
  expect(asked).toEqual(["?locale=en"]);
  for (const [change, search] of [
    [() => void window.dispatchEvent(new Event("focus")), "?locale=en"],
    [() => void document.dispatchEvent(new Event("visibilitychange")), "?locale=en"],
    [() => window.history.pushState(null, "", "/en/dashboard?view=free"), "?locale=en&view=free"],
    [() => window.history.back(), "?locale=en"],
  ] as const) {
    const before = asked.length;
    let release = () => undefined as void;
    hold = new Promise((resolve) => { release = resolve; });
    await page.evaluate(change);
    await expect(option).toHaveCount(0);
    await expect.poll(() => asked.length).toBe(before + 1);
    expect(asked.at(-1)).toBe(search);
    release();
    await expect(option).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  expect(asked).toHaveLength(5);
});
