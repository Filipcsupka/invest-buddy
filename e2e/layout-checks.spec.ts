import { expect, test, type Locator } from "@playwright/test";
import { fill, formatDate, formatPercent, getMessages } from "../src/i18n";
import { recordSignalDisplay } from "../src/i18n/record-signal";
import { decisionWords } from "../src/i18n/ticker-decision";

const locale = "sk";
const noSignal = decisionWords(locale).noSignal;

const cellProblems = (tables: Locator) => tables.evaluateAll((elements) => elements.flatMap((table) => [...table.querySelectorAll<HTMLElement>("th, td")].flatMap((cell) => {
  const name = `${cell.tagName.toLowerCase()}.${cell.className}: ${cell.textContent?.trim().slice(0, 40)}`;
  const box = cell.getBoundingClientRect();
  const overflow = cell.scrollWidth > cell.clientWidth ? [`${name} ${cell.scrollWidth}/${cell.clientWidth}`] : [];
  const outside = [...cell.querySelectorAll(".kit-chip")].filter((chip) => {
    const rect = chip.getBoundingClientRect();
    return rect.left < box.left - 0.5 || rect.right > box.right + 0.5 || rect.top < box.top - 0.5 || rect.bottom > box.bottom + 0.5;
  }).map(() => `${name} chip outside its cell`);
  return [...overflow, ...outside];
})));

for (const width of [1440, 390]) {
  test(`track record text and chips stay inside their columns at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/${locale}/track-record`);
    const card = page.locator("[aria-labelledby='log']");
    const log = card.locator("table");
    await expect(log.locator("tbody tr").first()).toBeVisible();
    expect(await log.locator(".kit-chip").count()).toBeGreaterThan(0);
    expect(await cellProblems(log)).toEqual([]);

    const m = getMessages(locale).trackRecord;
    const signals = [
      { source: "score", state: "Setup met (>=18)" },
      { source: "score", state: "Criteria broken" },
      { source: "judge", state: "HIGH_CONVICTION_ADD" },
      { source: "judge", state: "REDUCE" },
    ] as const;
    const measured = fill(m.returnCell, { stock: formatPercent(locale, -0.1234), excess: formatPercent(locale, -0.1678) });
    await card.evaluate((card, { heads, rows }) => {
      const scroll = document.createElement("div");
      scroll.className = "kit-table-scroll";
      const table = document.createElement("table");
      table.className = "kit-table rp-signal-table";
      table.dataset.density = "compact";
      const head = table.createTHead().insertRow();
      heads.forEach((text, index) => {
        const cell = document.createElement("th");
        cell.scope = "col";
        cell.textContent = text;
        if (index === 2) cell.className = "rp-signal-assessment";
        head.append(cell);
      });
      const chip = card.querySelector(".kit-chip")!;
      const body = table.createTBody();
      for (const row of rows) {
        const line = body.insertRow();
        row.cells.forEach((text, index) => {
          const cell = document.createElement(index === 1 ? "th" : "td");
          if (index === 2) cell.className = "rp-signal-assessment";
          if (index === 2 && row.chip) {
            const copy = chip.cloneNode(true) as HTMLElement;
            copy.querySelector(".kit-chip-label")!.textContent = text;
            cell.append(copy);
          } else cell.textContent = text;
          line.append(cell);
        });
      }
      scroll.append(table);
      card.setAttribute("data-flush", "");
      card.querySelector(".rp-card-body")!.replaceChildren(scroll);
    }, {
      heads: [m.date, m.ticker, decisionWords(locale).decision, m.return1, m.return5, m.return20, m.return60],
      rows: signals.map((signal) => {
        const { verdict, label } = recordSignalDisplay(locale, signal, true);
        return { chip: Boolean(verdict), cells: [formatDate(locale, "2026-10-28"), "MOWI.OL", label, measured, measured, measured, m.pending] };
      }),
    });
    const table = page.locator(".rp-signal-table");
    await expect(table.locator("tbody tr")).toHaveCount(signals.length);
    await expect(table.locator(".kit-chip")).toHaveCount(3);
    expect(await cellProblems(table)).toEqual([]);
  });

  test(`dashboard score tiles stay within 160 px at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/${locale}/dashboard`);
    const cards = page.locator("[aria-labelledby='score-strip-title'] li");
    await expect(cards.first()).toBeVisible();
    await expect(cards.filter({ visible: true })).toHaveCount(width === 390 ? 8 : 12);
    const measured = await cards.evaluateAll((items, text) => {
      const tallest = () => Math.max(...items.map((item) => item.getBoundingClientRect().height));
      const rendered = tallest();
      const labels = items.flatMap((item) => [...item.querySelectorAll(".kit-chip-label")]);
      for (const label of labels) label.textContent = text;
      return { rendered, labels: labels.length, longest: tallest(), overflowing: items.filter((item) => item.scrollWidth > item.clientWidth).length };
    }, noSignal);
    expect(measured.rendered).toBeLessThanOrEqual(160);
    expect(measured.labels).toBe(12);
    expect(measured.longest).toBeLessThanOrEqual(160);
    expect(measured.overflowing).toBe(0);
  });
}

test("the passed checks start folded and open and close from the keyboard", async ({ page }) => {
  await page.goto(`/${locale}/company/NVDA`);
  await page.waitForLoadState("networkidle");
  const disclosure = page.locator("[data-all-checks]");
  const summary = disclosure.locator("summary");
  const passed = disclosure.locator("li[data-check='met']").first();
  await expect(summary).toHaveText(decisionWords(locale).showAllChecks);
  await expect(disclosure).not.toHaveAttribute("open");
  await expect(passed).toBeHidden();
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(passed).toBeVisible();
  await page.keyboard.press("Space");
  await expect(passed).toBeHidden();
});

test("score bars and coverage pips keep their fill in forced colors", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto(`/${locale}/dashboard`);
  const card = page.locator("[aria-labelledby='score-strip-title'] li").first();
  await expect(card).toBeVisible();
  for (const selector of [".kit-scorepair-track", ".kit-coverage-pips"]) {
    const mark = card.locator(selector).first();
    await expect(mark).toHaveCSS("background-image", /linear-gradient/);
    await expect(mark).toHaveCSS("border-top-style", "solid");
  }
});
