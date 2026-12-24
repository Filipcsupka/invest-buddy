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
        const scroll = element.closest(".kit-table-scroll,.table-scroll,.kit-tabs,.side-scroll");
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

for (const path of ["/en", "/sk"] as const) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`home sign-up form on ${path} fits its card at 360 px with readable labels (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize({ width: 360, height: 800 });
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      const card = page.locator("#join .kit-card");
      await card.scrollIntoViewIfNeeded();
      await expect(card.locator("label").first()).toBeVisible();
      const report = await card.evaluate((card) => {
        const channels = (value: string) => {
          const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
          context.fillStyle = value;
          context.fillRect(0, 0, 1, 1);
          return [...context.getImageData(0, 0, 1, 1).data];
        };
        const luminance = ([r, g, b]: number[]) => [r, g, b].map((channel) => channel! / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
        const surface = (element: HTMLElement) => {
          for (let node: HTMLElement | null = element; node; node = node.parentElement) {
            const background = channels(getComputedStyle(node).backgroundColor);
            if (background[3]! > 0) return background;
          }
          return [255, 255, 255, 255];
        };
        const contrast = (element: HTMLElement) => {
          const [text, back] = [luminance(channels(getComputedStyle(element).color)), luminance(surface(element))];
          return (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05);
        };
        const bounds = card.getBoundingClientRect();
        const outside = [...card.querySelectorAll<HTMLElement>("*")].filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && (rect.right > bounds.right + 0.5 || rect.left < bounds.left - 0.5);
        }).slice(0, 10).map((element) => `${element.tagName.toLowerCase()}.${element.className?.toString().replaceAll(" ", ".")}: ${Math.round(element.getBoundingClientRect().right)}px`);
        const labels = [...card.querySelectorAll<HTMLElement>("label")].map((label) => ({ text: label.textContent?.trim().slice(0, 40), contrast: Math.round(contrast(label) * 100) / 100 }));
        return { card: `${card.scrollWidth}/${card.clientWidth}`, document: `${document.documentElement.scrollWidth}/${document.documentElement.clientWidth}`, outside, labels };
      });
      expect(report.card.split("/")[0], JSON.stringify(report)).toBe(report.card.split("/")[1]);
      expect(report.document.split("/")[0], JSON.stringify(report)).toBe(report.document.split("/")[1]);
      expect(report.outside, JSON.stringify(report)).toEqual([]);
      expect(report.labels.length, JSON.stringify(report)).toBeGreaterThanOrEqual(2);
      for (const label of report.labels) expect(label.contrast, JSON.stringify(report)).toBeGreaterThanOrEqual(4.5);
    });
  }
}
