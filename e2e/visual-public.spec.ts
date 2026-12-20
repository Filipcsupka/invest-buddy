import { expect, test } from "@playwright/test";
import { capture, locales, navRoutes, preparePage, themes, widths } from "./visual";

test.describe.configure({ retries: 0 });

const routes = ["dashboard", "heatmap", "insiders", "methodology", "plus-preview?page=etf", "plus-preview?page=ideas", "pricing", "sizing", "stocks", "track-record"];

for (const locale of locales) {
  for (const width of widths) {
    for (const theme of themes) {
      test(`visitor navigation ${locale} ${width} ${theme}`, async ({ page }) => {
        test.setTimeout(180_000);
        await preparePage(page, width, theme);
        await page.goto(`/${locale}/dashboard`);
        await expect.poll(() => navRoutes(page, locale)).toEqual(routes.map((route) => `/${locale}/${route}`).sort());
        for (const route of ["", ...routes]) await capture(page, locale, `/${locale}${route ? `/${route}` : ""}`, theme, width, false);
      });
    }
  }
}
