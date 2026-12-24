import { expect, test } from "@playwright/test";

for (const [name, path] of [["insiders", "/en/insiders"], ["Slovak ideas", "/sk/ideas"], ["long-label strip", "/sk/dashboard"]] as const) {
  test(`${name} stays within its cards and the 390 px viewport`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    if (name === "long-label strip") {
      const label = page.locator("a[class*='tile'] .kit-chip-label").first();
      await expect(label).toBeVisible();
      await label.evaluate((label) => {
        label.textContent = "Pokles v rastúcom trende";
      });
    }
    const overflow = await page.locator("main").evaluate((main) => {
      const viewportRight = document.documentElement.clientWidth;
      const offenders = [...main.querySelectorAll<HTMLElement>("*")].filter((element) => {
        const scroll = element.closest(".kit-table-scroll,.table-scroll,.kit-tabs,.co-tabs-list,.side-scroll");
        if (scroll) return false;
        const rect = element.getBoundingClientRect();
        const card = element.closest<HTMLElement>(".rp-card,.rp-filter,a[class*='tile']");
        const right = Math.min(viewportRight, card?.getBoundingClientRect().right ?? viewportRight);
        return rect.right > right + 0.5 || rect.left < (card?.getBoundingClientRect().left ?? 0) - 0.5;
      }).slice(0, 10).map((element) => `${element.tagName.toLowerCase()}.${element.className?.toString().replaceAll(" ", ".")}: ${Math.round(element.getBoundingClientRect().right)}px`);
      const cards = [...main.querySelectorAll<HTMLElement>(".rp-card,.rp-filter,a[class*='tile']")].filter((card) => card.scrollWidth !== card.clientWidth).map((card) => `${card.className}: ${card.scrollWidth}/${card.clientWidth}`);
      return { main: `${main.scrollWidth}/${main.clientWidth}`, document: `${document.documentElement.scrollWidth}/${document.documentElement.clientWidth}`, cards, offenders };
    });
    expect(overflow.main.split("/")[0], JSON.stringify(overflow)).toBe(overflow.main.split("/")[1]);
    expect(overflow.document.split("/")[0], JSON.stringify(overflow)).toBe(overflow.document.split("/")[1]);
    expect(overflow.cards, JSON.stringify(overflow)).toEqual([]);
    expect(overflow.offenders, JSON.stringify(overflow)).toEqual([]);
  });
}
