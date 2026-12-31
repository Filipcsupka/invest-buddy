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

export async function capture(page: Page, locale: string, route: string, theme: "light" | "dark", owner: boolean) {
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
}
