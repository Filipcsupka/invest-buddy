import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (file: string) => readFileSync(file, "utf8");
const withoutNegations = (selector: string) => selector.replace(/:not\([^()]*\)/g, "");
const selectors = (sheet: string) => [...sheet.matchAll(/(?:^|[{}])\s*([^{}@]+?)\s*\{/g)].flatMap((match) => match[1].split(",").map((selector) => selector.trim()));
const classNames = (selector: string) => [...withoutNegations(selector).matchAll(/\.([a-zA-Z][\w-]*)/g)].map((match) => match[1]);

const LANDING_ONLY = ["hero", "hero-copy", "hit-list", "hit-points", "ledger-head", "ledger-quiet", "rule-def", "rule-line", "rule-name", "rule-points", "rulebook-group", "scale-axis", "scale-bands", "scale-bar", "scale-overrides", "scale-range", "score-of", "specimen", "specimen-foot", "specimen-score", "specimen-state", "tb-field", "tb-stamp", "title-block"];

it("keeps landing-only selectors out of the sheet every route loads", () => {
  const shared = new Set(selectors(read("src/app/globals.css")).flatMap(classNames));
  expect(shared.size).toBeGreaterThan(200);
  expect(LANDING_ONLY.filter((name) => shared.has(name))).toEqual([]);
  expect(shared.has("rule-table")).toBe(true);
});

it("links the company page styles from the static company segment so the page body is not held back for them", () => {
  const layout = read("src/app/[locale]/(app)/company/layout.tsx");
  expect(layout).toContain('import "./[ticker]/page";');
  expect(layout).not.toMatch(/params|requestStarted|connection\(/);
});

it("keeps the footer below the fold while the page skeleton shows", () => {
  expect(read("src/app/globals.css")).toContain(".page.loading {\n  min-height: 100dvh;\n}");
  expect(read("src/app/[locale]/page-loading.tsx")).toContain('className="frame page loading"');
});
