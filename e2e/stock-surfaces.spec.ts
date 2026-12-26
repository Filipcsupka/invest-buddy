import { expect, test } from "@playwright/test";

test("Stocks renders as a table at 1440 with the full sidebar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 844 });
  await page.goto("/en/stocks");
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toHaveAttribute("aria-expanded", "true");
  const table = page.locator("#scanner-results").getByRole("table");
  await expect(table).toHaveCount(1);
  await expect(table.locator("tr[data-ticker]").first()).toHaveCSS("display", "table-row");
  await expect(table.locator("..")).toHaveCSS("overflow-y", "visible");
  await expect(table.locator("..")).not.toHaveAttribute("tabindex", "0");
  const heading = table.getByRole("columnheader", { name: "Technical score" });
  await page.evaluate(() => {
    const table = document.querySelector("#scanner-results table")!;
    window.scrollBy(0, table.getBoundingClientRect().top + 80);
  });
  await expect(heading).toBeInViewport();
});

test("Stocks sorts and expands the decision checks at 390", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/en/stocks");
  const results = page.locator("#scanner-results");
  const sort = results.getByRole("link", { name: "Technical score" });
  await sort.click();
  await expect(page).toHaveURL(/\/en\/stocks\?sort=technical#scanner-results$/);
  await expect(results.locator("#scanner-sort-technical")).toHaveAttribute("aria-sort", "descending");
  await sort.click();
  await expect(page).toHaveURL(/\/en\/stocks\?sort=technical&dir=asc#scanner-results$/);
  await expect(results.locator("#scanner-sort-technical")).toHaveAttribute("aria-sort", "ascending");
  const row = results.locator("tr[data-ticker]").first();
  await expect(row.locator(".kit-company-id")).toBeVisible();
  await expect(row.locator(".kit-company-name")).toBeVisible();
  await expect(row.locator(".kit-chip-label")).toBeVisible();
  await expect(row.locator(".kit-scorepair")).toHaveCount(1);
  await expect(row.locator(".kit-scorepair-label")).toHaveText(["Company", "Technical"]);
  const coverage = row.locator(".kit-coverage-text");
  await expect(coverage).toHaveCount(2);
  for (const meter of await coverage.all()) {
    await expect(meter).toBeVisible();
    await expect(meter).toHaveText(/Evidence coverage: \d+\/10/);
  }
  await expect(row.locator(".col-sector")).toBeHidden();
  await expect(row.locator(".instrument-identity")).toBeHidden();
  const disclosure = row.locator("details");
  await expect(row.locator("th details")).toHaveCount(0);
  const check = disclosure.getByText("Company data at least 6/10", { exact: false });
  await expect(check).toBeHidden();
  await disclosure.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(check).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

for (const width of [1440, 390]) {
  test(`company section tabs move by keyboard and mark the open section at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/en/company/NVDA");
    const tabs = page.getByRole("navigation", { name: "Sections of this page" });
    await expect(tabs.getByRole("link")).toHaveText(["Overview", "Rules", "Chart", "History", "Filings", "Sources"]);
    for (const [name, id] of [["Rules", "rules"], ["Chart", "chart"], ["History", "history"], ["Filings", "filings"], ["Sources", "sources"], ["Overview", "overview"]]) {
      const tab = tabs.getByRole("link", { name });
      await tab.focus();
      await page.keyboard.press("Enter");
      await expect(tab).toHaveAttribute("aria-current", "location");
      await expect(tab).toBeInViewport();
      await expect(page.locator(`#${id}`)).toBeInViewport();
    }
  });

  test(`stocks shows the first result above the fold and filters by the browser watchlist at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/en/stocks");
    const rows = page.locator("#scanner-results tr[data-ticker]");
    await expect(rows.first().locator("a.ticker")).toBeInViewport();
    const total = await rows.count();
    const ticker = await rows.nth(1).getAttribute("data-ticker");
    await page.getByRole("button", { name: `${ticker} in my watchlist` }).click();
    const filter = page.getByRole("button", { name: /My watchlist on this page/ });
    await filter.click();
    await expect(rows.filter({ visible: true })).toHaveCount(1);
    await expect(page.locator(`#scanner-results tr[data-ticker="${ticker}"]`)).toBeVisible();
    await filter.click();
    await expect(rows.filter({ visible: true })).toHaveCount(total);
    await page.goto(`/en/company/${ticker}`);
    await expect(page.getByRole("button", { name: `${ticker} in my watchlist` })).toHaveAttribute("aria-pressed", "true");
  });
}

for (const width of [1440, 1200, 768, 390]) {
  test(`company header keeps the star clear of the ticker at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/en/company/NVDA");
    const star = await page.getByRole("button", { name: "NVDA in my watchlist" }).boundingBox();
    const ticker = await page.locator(".title-ticker").evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().right;
    });
    expect(star!.x).toBeGreaterThanOrEqual(ticker);
  });
}

test("a section link opens the company page at that section", async ({ page }) => {
  await page.goto("/en/stocks");
  await page.goto("/en/company/NVDA#chart");
  await expect(page.locator("#chart")).toBeInViewport();
  await expect(page.getByRole("navigation", { name: "Sections of this page" }).getByRole("link", { name: "Chart" })).toHaveAttribute("aria-current", "location");
});

for (const width of [1440, 390]) {
  test(`stocks lists every starred company in the browser, also off the open page, at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/en/company/NVDA");
    await page.getByRole("button", { name: "NVDA in my watchlist" }).click();
    await page.goto("/en/company/AMD");
    await page.getByRole("button", { name: "AMD in my watchlist" }).click();
    const requests: string[] = [];
    page.on("request", (request) => requests.push(`${request.url()} ${request.postData() ?? ""} ${request.headers().cookie ?? ""}`));
    await page.goto("/en/stocks?q=AMD");
    await expect(page.locator('#scanner-results tr[data-ticker="NVDA"]')).toHaveCount(0);
    const saved = page.getByRole("navigation", { name: "Saved in this browser" });
    await expect(saved.getByRole("link")).toHaveText(["NVDA", "AMD"]);
    await expect(page.getByRole("button", { name: /My watchlist on this page/ })).toContainText("1");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await saved.getByRole("link", { name: "NVDA" }).hover();
    await page.waitForTimeout(300);
    expect(requests.filter((entry) => entry.includes("NVDA"))).toEqual([]);
    await saved.getByRole("link", { name: "NVDA" }).click();
    await expect(page).toHaveURL(/\/en\/company\/NVDA$/);
    await page.goto("/sk/stocks");
    await expect(page.getByRole("navigation", { name: "Uložené v tomto prehliadači" }).getByRole("link")).toHaveText(["NVDA", "AMD"]);
  });
}

test("stocks filters live in the URL", async ({ page }) => {
  await page.goto("/en/stocks");
  await page.getByText("More filters", { exact: true }).click();
  await page.getByLabel("Sort by").selectOption("ticker");
  await page.getByLabel("Search the universe").fill("NVDA");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/\/en\/stocks\?q=NVDA&.*sort=ticker/);
  await expect(page.getByLabel("Sort by")).toHaveValue("ticker");
  await expect(page.locator("#scanner-results tr[data-ticker]")).toHaveCount(1);
});

test("sector map draws equal tiles without a market cap on fixture data", async ({ page }) => {
  await page.goto("/en/heatmap");
  const map = page.getByRole("group", { name: /Sector map with equal tiles/ });
  await expect(map).toBeVisible();
  await expect(page.locator("main")).not.toContainText("Market cap (USD)");
  await map.locator("a").first().focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/en\/company\/[A-Z.]+$/);
});
