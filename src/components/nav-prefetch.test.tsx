import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { ReactNode } from "react";

vi.mock("next/link", () => ({
  default: ({ prefetch, children, href, ...rest }: { prefetch?: boolean | null; children?: ReactNode; href: string }) => <a href={href} data-prefetch={String(prefetch)} {...rest}>{children}</a>,
}));
const route = vi.hoisted(() => ({ pathname: "/en/dashboard" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));
vi.mock("@/data/store", () => ({ latestScores: async () => ({ rows: [], sample: false, lastUpdated: null, stale: false }) }));
import { Footer, Nav } from "./nav";
import { TopBar } from "./nav-top";

const prefetchOf = (html: string, href: string) => new RegExp(`<a href="${href.replace(/[?]/g, "\\?")}" data-prefetch="([^"]+)"`).exec(html)?.[1];

it.each(["en", "sk"] as const)("keeps %s footer and legal links from prefetching", async (locale) => {
  const html = renderToStaticMarkup(await Footer({ locale, data: false }));
  for (const path of ["methodology", "legal/privacy", "legal/terms", "legal/disclaimer"]) expect(prefetchOf(html, `/${locale}/${path}`), path).toBe("false");
});

it.each([["en", "sk"], ["sk", "en"]] as const)("keeps the %s language switch from prefetching in both shells", (locale, target) => {
  route.pathname = `/${locale}/dashboard`;
  expect(prefetchOf(renderToStaticMarkup(<Nav locale={locale} />), `/${target}/dashboard`)).toBe("false");
  expect(prefetchOf(renderToStaticMarkup(<TopBar locale={locale} />), `/${target}/dashboard`)).toBe("false");
});

it("prefetches sidebar pages only after intent and never the locked previews", () => {
  route.pathname = "/en/dashboard";
  const saved = { markets: process.env.MARKETS_VIEWS, use: process.env.EODHD_PRIVATE_USE };
  Object.assign(process.env, { MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "on" });
  try {
    const html = renderToStaticMarkup(<Nav locale="en" />);
    for (const path of ["dashboard", "methodology", "pricing", "etf", "indices", "economy", "calendar"]) expect(prefetchOf(html, `/en/${path}`), path).toBe("false");
    for (const page of ["stocks", "heatmap", "track-record", "news"]) expect(prefetchOf(html, `/en/plus-preview?page=${page}`), page).toBe("false");
  } finally {
    for (const [key, value] of [["MARKETS_VIEWS", saved.markets], ["EODHD_PRIVATE_USE", saved.use]] as const) if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});

it("keeps welcome links and the pricing lock link from prefetching on view", () => {
  for (const file of ["src/components/welcome/sections.tsx", "src/components/welcome/story.tsx"]) {
    const source = readFileSync(file, "utf8");
    expect(source, file).not.toMatch(/from "next\/link"|<Link\b/);
    expect(source, file).toContain('from "@/components/kit/intent-link"');
  }
  expect(readFileSync("src/components/paywall/lock-card.tsx", "utf8")).toMatch(/href=\{href\} prefetch=\{false\}/);
});
