import { expect, test } from "@playwright/test";

test("the longest Slovak state label stays inside a 150 px pill and a 197 px tile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sk/dashboard");
  const tile = page.locator("a[class*='tile']").filter({ has: page.locator(".kit-chip") }).first();
  await expect(tile).toBeVisible();
  const measurements = await tile.evaluate((element) => {
    element.style.width = "197px";
    const chip = element.querySelector<HTMLElement>(".kit-chip")!;
    chip.style.width = "150px";
    chip.querySelector<HTMLElement>(".kit-chip-label")!.textContent = "Pokles v rastovom trende";
    const label = chip.querySelector<HTMLElement>(".kit-chip-label")!.getBoundingClientRect();
    const pill = chip.getBoundingClientRect();
    const card = element.getBoundingClientRect();
    return { labelRight: label.right, pillRight: pill.right, cardRight: card.right, pillLeft: pill.left, cardLeft: card.left, pillWidth: pill.width, cardWidth: card.width, chipScrollWidth: chip.scrollWidth, chipClientWidth: chip.clientWidth };
  });
  expect(measurements.pillWidth).toBe(150);
  expect(measurements.cardWidth).toBe(197);
  expect(measurements.labelRight).toBeLessThanOrEqual(measurements.pillRight);
  expect(measurements.pillRight).toBeLessThanOrEqual(measurements.cardRight);
  expect(measurements.pillLeft).toBeGreaterThanOrEqual(measurements.cardLeft);
  expect(measurements.chipScrollWidth).toBe(measurements.chipClientWidth);
});
