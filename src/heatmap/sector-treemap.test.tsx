import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getMessages } from "@/i18n";
import { getHeatmapMessages } from "@/i18n/heatmap-messages";
import { stateOrder } from "@/i18n/rules";
import { contrast, tokens } from "../../scripts/check-contrast";
import { SectorTreemap } from "./sector-treemap";
import type { TreemapRow } from "./treemap";
import { getTreemapMessages } from "./treemap-messages";

const rows: TreemapRow[] = [
  { ticker: "NVDA", name: "NVIDIA Corporation", sector: "AI & semiconductors", marketCap: 4.2e12, state: "setup" },
  { ticker: "AMD", name: "Advanced Micro Devices", sector: "AI & semiconductors", marketCap: 3e11, state: "watch" },
  { ticker: "NET", name: "Cloudflare, Inc.", sector: "Cybersecurity", marketCap: 6e10, state: "broken" },
  { ticker: "TINY", name: "Tiny Corp", sector: "Cybersecurity", marketCap: 1e8, state: "ignore" },
  { ticker: "NEW", name: "New Listing", sector: "Biotech", marketCap: null, state: "insufficient" },
];

describe.each(["en", "sk"] as const)("SectorTreemap (%s)", (locale) => {
  const html = renderToStaticMarkup(<SectorTreemap locale={locale} rows={rows} />);
  const states = getMessages(locale).states;

  it("links and names every tile with its ticker, company and rule state", () => {
    const links = [...html.matchAll(/<a href="([^"]+)"[^>]*data-state="[^"]+"><title>([^<]+)<\/title>/g)];
    expect(links.map((link) => link[1])).toEqual(["NVDA", "AMD", "NET", "TINY"].map((ticker) => `/${locale}/company/${ticker}`));
    expect(links[0][2]).toContain("NVDA, NVIDIA Corporation");
    expect(links[0][2]).toContain(states.setup);
  });
  it("names the map and its sectors and hides the drawn labels from screen readers", () => {
    expect(html).toMatch(/<svg[^>]*role="group"[^>]*aria-label="[^"]+"/);
    expect(html.match(/<g role="group" aria-label="[^"]+"/g)).toHaveLength(2);
    expect(html).toMatch(/viewBox="0 0 1000 700" preserveAspectRatio="none" role="none"/);
    expect(html.slice(html.indexOf('aria-hidden="true"><g'))).toContain(">NVDA</text>");
  });
  it("lists every row in the table, including the one without a market cap", () => {
    const table = html.slice(html.indexOf("<details"));
    expect(table).toMatch(/role="region" aria-label="[^"]+" tabindex="0"/);
    expect(table.match(/<th scope="row">/g)).toHaveLength(rows.length);
    for (const row of rows) expect(table).toContain(row.ticker);
  });
  it("shows a label and an icon for each state in the legend", () => {
    const legend = html.slice(0, html.indexOf("</ul>"));
    for (const state of stateOrder) if (rows.some((row) => row.state === state)) expect(legend).toContain(states[state]); else expect(legend).not.toContain(states[state]);
  });
});

it.each(["en", "sk"] as const)("shows every ticker at the same size and no market cap with equal tiles (%s)", (locale) => {
  const html = renderToStaticMarkup(<SectorTreemap locale={locale} rows={rows.map((row) => ({ ...row, marketCap: null }))} sizing="equal" />);
  const areas = [...html.matchAll(/<\/title><rect x="[^"]+" y="[^"]+" width="([^"]+)" height="([^"]+)"/g)].map((rect) => Number(rect[1]) * Number(rect[2]));
  expect(areas).toHaveLength(rows.length);
  for (const area of areas) expect(Math.abs(area / (700_000 / rows.length) - 1)).toBeLessThan(0.01);
  expect(html).not.toMatch(/USD|market cap|kapitaliz/i);
});

describe.each(["en", "sk"] as const)("SectorTreemap sized by annual revenue (%s)", (locale) => {
  const revenue: Record<string, number | null> = { NVDA: 6e10, AMD: 2e10, NET: 1e9, TINY: null, NEW: null };
  const sized = rows.map((row) => ({ ...row, marketCap: null, revenue: revenue[row.ticker] }));
  const html = renderToStaticMarkup(<SectorTreemap locale={locale} rows={sized} sizing="revenue" />);
  const copy = getHeatmapMessages(locale).treemapRevenue;
  const areas = new Map([...html.matchAll(/<a href="[^"]+\/company\/([^"]+)"[^>]*><title>[^<]+<\/title><rect x="[^"]+" y="[^"]+" width="([^"]+)" height="([^"]+)"/g)].map((tile) => [tile[1], Number(tile[2]) * Number(tile[3])]));

  it("draws every ticker, with area proportional to revenue and the median size for a ticker without one", () => {
    expect([...areas.keys()].sort()).toEqual(rows.map((row) => row.ticker).sort());
    const weights: Record<string, number> = { NVDA: 6e10, AMD: 2e10, NET: 1e9, TINY: 2e10, NEW: 2e10 };
    const total = Object.values(weights).reduce((sum, value) => sum + value, 0);
    for (const [ticker, weight] of Object.entries(weights)) expect(Math.abs(areas.get(ticker)! / (700_000 * weight / total) - 1), ticker).toBeLessThan(0.03);
  });
  it("says in the caption and the table that revenue sizes the tiles, and counts the tickers without one", () => {
    expect(html).toContain(copy.legend);
    expect(html).toContain(copy.missing.replace("{n}", "2"));
    expect(html).toContain(`<th scope="col" class="num">${copy.column}</th>`);
    expect(html).toContain(copy.tileMissing.replace("{ticker}", "TINY").replace("{name}", "Tiny Corp").replace("{state}", getMessages(locale).states.ignore));
    expect(html).toMatch(/<title>NVDA, NVIDIA Corporation: [^<]*USD<\/title>/);
    expect(html).not.toMatch(/market cap|kapitaliz/i);
  });
});

it.each(["en", "sk"] as const)("falls back to equal tiles when no ticker has a revenue (%s)", (locale) => {
  const html = renderToStaticMarkup(<SectorTreemap locale={locale} rows={rows.map((row) => ({ ...row, marketCap: null, revenue: null }))} sizing="revenue" />);
  expect(html).toContain(getTreemapMessages(locale).equal.legend);
  const areas = [...html.matchAll(/<\/title><rect x="[^"]+" y="[^"]+" width="([^"]+)" height="([^"]+)"/g)].map((rect) => Number(rect[1]) * Number(rect[2]));
  expect(areas).toHaveLength(rows.length);
  for (const area of areas) expect(Math.abs(area / (700_000 / rows.length) - 1)).toBeLessThan(0.01);
  expect(html).not.toMatch(/USD|revenue|tržb/i);
});

it("renders a message instead of an empty map", () => {
  expect(renderToStaticMarkup(<SectorTreemap locale="en" rows={[]} />)).toContain("No tracked ticker has a stored market cap.");
});

it("keeps tile text at AA contrast on every state colour in both themes", () => {
  const palette = tokens(readFileSync("src/app/globals.css", "utf8"));
  for (const state of ["setup", "watch", "wait", "ignore", "broken", "none"]) for (const theme of ["light", "dark"] as const) expect(contrast(palette.get(`st-${state}`)![theme], palette.get(`st-${state}-on`)![theme]), `${state} ${theme}`).toBeGreaterThanOrEqual(4.5);
});

it("ships no client JavaScript", () => {
  for (const file of ["sector-treemap.tsx", "treemap.ts", "treemap-labels.ts", "treemap-messages.ts", "annual-revenue.ts"]) expect(readFileSync(`src/heatmap/${file}`, "utf8")).not.toContain("use client");
});
