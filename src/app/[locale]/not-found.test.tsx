import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const params = vi.fn();
vi.mock("next/navigation", () => ({ useParams: () => params() }));
import { SEARCH_OPEN_EVENT } from "@/components/search/search-trigger";
import NotFound from "./not-found";

it.each([
  ["en", "Page not found", "Search tickers and pages", "Open the dashboard", "Main pages", ["Home", "Methodology", "Pricing"]],
  ["sk", "Stránka sa nenašla", "Hľadať tickery a stránky", "Otvoriť prehľad", "Hlavné stránky", ["Úvod", "Metodika", "Cenník"]],
] as const)("404 page (%s) offers search and the main links", (locale, title, search, action, navLabel, names) => {
  params.mockReturnValue({ locale });
  const html = renderToStaticMarkup(<NotFound />);
  expect(html).toContain(`<h1 class="title">${title}</h1>`);
  expect(html).toMatch(new RegExp(`<button type="button" class="button" aria-haspopup="dialog">.*?${search}</button>`));
  expect(html).toMatch(new RegExp(`<a class="button secondary" href="/${locale}/dashboard">${action}`));
  expect(html).toContain(`<nav class="actions" aria-label="${navLabel}">`);
  const paths = ["", "/methodology", "/pricing"];
  names.forEach((name, i) => expect(html).toContain(`<a href="/${locale}${paths[i]}">${name}</a>`));
  expect(html).not.toMatch(/stock screen|prehľad akcií/i);
});

it("falls back to English for an unknown locale", () => {
  params.mockReturnValue({ locale: "xx" });
  expect(renderToStaticMarkup(<NotFound />)).toContain('href="/en/dashboard"');
});

it("opens the search of the surrounding shell, so the page mounts no second trigger", () => {
  const page = readFileSync("src/app/[locale]/not-found.tsx", "utf8");
  expect(page).toContain("window.dispatchEvent(new Event(SEARCH_OPEN_EVENT))");
  expect(page).not.toMatch(/SearchTrigger|SearchBox/);
  expect(readFileSync("src/components/search/search-trigger.tsx", "utf8")).toContain("window.addEventListener(SEARCH_OPEN_EVENT, onRequest)");
  expect(SEARCH_OPEN_EVENT).toBe("investbuddy:search-open");
  for (const shell of ["(app)", "(marketing)"]) expect(readFileSync(`src/app/[locale]/${shell}/not-found.tsx`, "utf8")).toContain('export { default } from "../not-found"');
});
