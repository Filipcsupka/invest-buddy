import { expect, test } from "@playwright/test";
import { capture, locales, navRoutes, preparePage, themes, widths } from "./visual";

test.describe.configure({ retries: 0 });

const routes = ["calendar", "congress", "dashboard", "economy", "etf", "etf/track-record", "heatmap", "ideas", "indices", "insiders", "methodology", "news", "pricing", "screener", "sizing", "stocks", "track-record"];
const ownerPages = ["account", "owner-allocation", "owner/data", "owner/horizons"];
const visitorRoutes = ["dashboard", "heatmap", "methodology", "plus-preview?page=calendar", "plus-preview?page=congress", "plus-preview?page=economy", "plus-preview?page=etf", "plus-preview?page=ideas", "plus-preview?page=indices", "plus-preview?page=insiders", "plus-preview?page=news", "plus-preview?page=screener", "pricing", "sizing", "stocks", "track-record"];

for (const locale of locales) {
  for (const width of widths) {
    for (const theme of themes) {
      test(`owner navigation ${locale} ${width} ${theme}`, async ({ page }) => {
        test.setTimeout(240_000);
        await preparePage(page, width, theme);
        await page.goto(`/${locale}/dashboard`);
        await expect(page.locator('nav[data-audience="owner"]')).toBeAttached();
        await expect.poll(() => navRoutes(page, locale)).toEqual(routes.map((route) => `/${locale}/${route}`).sort());
        for (const route of ["", ...routes, ...ownerPages]) await capture(page, locale, `/${locale}${route ? `/${route}` : ""}`, theme, width, true);
      });
      test(`markets visitor navigation ${locale} ${width} ${theme}`, async ({ browser }) => {
        test.setTimeout(240_000);
        const context = await browser.newContext({ baseURL: test.info().project.use.baseURL as string, storageState: { cookies: [], origins: [] } });
        try {
          const page = await context.newPage();
          await preparePage(page, width, theme);
          await page.goto(`/${locale}/dashboard`);
          await expect.poll(() => navRoutes(page, locale)).toEqual(visitorRoutes.map((route) => `/${locale}/${route}`).sort());
          for (const route of ["", ...visitorRoutes]) await capture(page, locale, `/${locale}${route ? `/${route}` : ""}`, theme, width, false);
        } finally {
          await context.close();
        }
      });
    }
  }
}
