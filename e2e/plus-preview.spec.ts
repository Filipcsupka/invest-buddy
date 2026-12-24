import { expect, test } from "@playwright/test";

const areas = [["etf", "Sample ETF ratings", "Ukážka hodnotenia ETF"], ["ideas", "Sample recorded events", "Ukážka zaznamenaných udalostí"], ["insiders", "Sample insider filings", "Ukážka hlásení insiderov"]] as const;

for (const [area, en, sk] of areas) {
  for (const locale of ["en", "sk"] as const) {
    for (const width of [1440, 390]) {
      test(`${locale} ${area} preview shows its sample with the tier chip at ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        const response = await page.goto(`/${locale}/plus-preview?page=${area}`);
        expect(response?.status()).toBe(200);
        const sample = page.locator(`section[data-sample="${area}"]`);
        await expect(sample).toHaveCount(1);
        await expect(sample.getByRole("heading", { name: locale === "en" ? en : sk })).toBeVisible();
        await expect(sample.locator(".rp-card-meta [data-chip]").first()).toBeVisible();
        await expect(sample.locator(".rp-card-meta .stamp").first()).toBeVisible();
        await expect(sample.locator("a")).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        const cards = await sample.locator(".rp-card").evaluateAll((items) => items.filter((card) => card.scrollWidth > card.clientWidth).length);
        expect(cards).toBe(0);
      });
    }
  }
}
