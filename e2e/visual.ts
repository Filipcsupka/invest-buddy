import { expect, type Page } from "@playwright/test";

export const locales = ["en", "sk"] as const;
export const widths = [390, 1440] as const;
export const themes = ["light", "dark"] as const;

export async function preparePage(page: Page, width: number, theme: "light" | "dark") {
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date("2026-12-01T12:00:00.000Z"));
  await page.addInitScript((choice) => {
    localStorage.setItem("ib-theme", choice);
    localStorage.removeItem("ib-side");
  }, theme);
}

export async function navRoutes(page: Page, locale: string) {
  const hrefs = await page.locator("nav.nav-links a[href]").evaluateAll((links) => links.map((link) => {
    const url = new URL((link as HTMLAnchorElement).href);
    return `${url.pathname}${url.search}`;
  }));
  return [...new Set(hrefs.filter((href) => href.startsWith(`/${locale}/`)))].sort();
}

export async function capture(page: Page, locale: string, route: string, theme: "light" | "dark", width: number, owner: boolean) {
  const response = await page.goto(route);
  expect(response?.status(), route).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("main")).toBeVisible();
  await expect(page.locator(".page.loading[aria-busy=\"true\"], header.site-header[aria-hidden=\"true\"]")).toHaveCount(0, { timeout: 15_000 });
  if (owner && !["", "methodology", "pricing"].includes(route.slice(`/${locale}`.length).replace(/^\//, ""))) {
    await expect(page.locator('nav[data-audience="owner"]').first()).toBeAttached();
  } else if (owner) {
    await expect(page.locator(`header a[href="/${locale}/dashboard"]`)).toBeVisible();
  }
  await page.evaluate(() => document.fonts.ready);
  const path = new URL(route, "http://localhost").pathname.slice(`/${locale}`.length);
  const mask = [];
  if (["/dashboard", "/ideas"].includes(path)) mask.push(page.locator('section[class*="macro-events_card"]'));
  if (path === "/calendar") mask.push(page.locator('section[aria-labelledby="earnings"], section[aria-labelledby="macro"]'));
  if (path === "/track-record") mask.push(page.locator('section[aria-labelledby="periods"]'));
  if (path === "/economy") mask.push(page.locator('section[class*="macro-events_card"], section[aria-labelledby="upcoming"], section[aria-labelledby="recent"]'));
  if (path === "/owner/horizons") mask.push(page.locator('section.sheet-section'));
  if (path === "/account" && process.env.E2E_OWNER_EMAIL) mask.push(page.getByText(process.env.E2E_OWNER_EMAIL, { exact: true }));
  await expect(page).toHaveScreenshot(`${route.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_/, "") || "home"}-${locale}-${width}-${theme}${owner ? "-owner" : ""}.png`, {
    animations: "disabled",
    caret: "hide",
    fullPage: true,
    mask,
    maxDiffPixels: 0,
    threshold: 0.05,
    timeout: 15_000,
  });
}
