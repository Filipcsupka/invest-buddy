import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import type { IdentityState } from "./auth/identity-store";

const state = vi.hoisted(() => ({ current: { status: "server" } as IdentityState }));
vi.mock("next/navigation", () => ({ usePathname: () => "/en/pricing", useRouter: () => ({ push: () => undefined }) }));
vi.mock("./auth/identity-store", async (importOriginal) => ({ ...(await importOriginal<typeof import("./auth/identity-store")>()), useIdentity: () => state.current }));
vi.mock("@/data/store", () => ({ instrumentUniverse: async () => { throw new Error("the shell must not read the universe"); }, latestScores: async () => ({ rows: [], sample: false, lastUpdated: null, stale: false }) }));
import { getSearchMessages } from "@/i18n/search-messages";
import { Nav } from "./nav";
import { TopBar } from "./nav-top";

afterEach(() => { state.current = { status: "server" }; });
const as = (me: Extract<IdentityState, { status: "ready" }>["me"]) => { state.current = { status: "ready", me }; };
const css = readFileSync("src/components/nav-top.module.css", "utf8");

it.each(["en", "sk"] as const)("orders the %s top bar as brand, primary action, menu button, then the menu panel", (locale) => {
  const html = renderToStaticMarkup(<TopBar locale={locale} />);
  const order = ['class="brand ', "button cta", 'class="menu-toggle"', 'id="top-panel"', `href="/${locale}/methodology"`, `href="/${locale}/pricing"`, 'data-placement="bar"', "lang-switch"].map((part) => html.indexOf(part));
  expect(order.every((at) => at >= 0)).toBe(true);
  expect(order).toEqual([...order].sort((a, b) => a - b));
  expect(html).toMatch(/<button[^>]*class="menu-toggle"[^>]*aria-expanded="false"[^>]*aria-controls="top-panel"/);
  expect(html.match(/<header/g)).toHaveLength(1);
});

it("keeps one row under 900 px: the panel drops below the bar and opens from the menu button", () => {
  const phone = css.slice(css.indexOf("@media (max-width: 899px)"));
  expect(phone).toMatch(/\.panel \{[^}]*position: absolute;[^}]*display: none;/);
  expect(phone).toMatch(/\.bar\[data-open\] \.panel \{\s*display: grid;/);
  expect(css).not.toMatch(/flex-wrap: wrap/);
  expect(css).toMatch(/\.bar :focus-visible \{\s*outline-color: var\(--accent\);/);
});

it.each(["en", "sk"] as const)("offers sign-in in the %s menu to visitors only, without prefetch", (locale) => {
  const label = locale === "en" ? "Sign in" : "Prihlásiť sa";
  const inMenu = (html: string) => new RegExp(`<a class="[^"]*menuOnly[^"]*" href="/${locale}/sign-in\\?next=%2Fen%2Fpricing&amp;mode=sign-in">${label}</a>`).test(html);
  expect(inMenu(renderToStaticMarkup(<TopBar locale={locale} />))).toBe(true);
  as({ kind: "anon", markets: false });
  expect(inMenu(renderToStaticMarkup(<TopBar locale={locale} />))).toBe(true);
  for (const me of [{ kind: "owner", markets: true }, { kind: "customer", email: "a@b.cz", plan: "free", markets: false }] as const) {
    as(me);
    expect(inMenu(renderToStaticMarkup(<TopBar locale={locale} />))).toBe(false);
  }
  state.current = { status: "pending" };
  expect(inMenu(renderToStaticMarkup(<TopBar locale={locale} />))).toBe(false);
});

it.each(["en", "sk"] as const)("mounts the %s search trigger in both shells without any ticker in the shared markup", (locale) => {
  const labels = getSearchMessages(locale);
  const saved = { markets: process.env.MARKETS_VIEWS, use: process.env.EODHD_PRIVATE_USE, mode: process.env.DATA_MODE };
  Object.assign(process.env, { MARKETS_VIEWS: "on", EODHD_PRIVATE_USE: "off", DATA_MODE: "fixture" });
  try {
    for (const me of [null, { kind: "owner", markets: true }, { kind: "customer", email: "a@b.cz", plan: "plus", markets: false }] as const) {
      if (me) as(me);
      const side = renderToStaticMarkup(<Nav locale={locale} />);
      const bar = renderToStaticMarkup(<TopBar locale={locale} />);
      expect(side).toMatch(new RegExp(`<button[^>]*data-placement="side"[^>]*aria-label="${labels.open}"[^>]*aria-haspopup="dialog"`));
      expect(bar).toMatch(new RegExp(`<button[^>]*data-placement="bar"[^>]*aria-label="${labels.open}"[^>]*aria-haspopup="dialog"`));
      for (const html of [side, bar]) {
        expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(1);
        expect(html).not.toMatch(/\/company\/|role="option"|role="listbox"/);
      }
    }
  } finally {
    for (const [key, value] of [["MARKETS_VIEWS", saved.markets], ["EODHD_PRIVATE_USE", saved.use], ["DATA_MODE", saved.mode]] as const) if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});

it("keeps the universe out of the shells: neither imports the ticker reader", () => {
  for (const file of ["src/components/nav.tsx", "src/components/nav-top.tsx", "src/components/search/search-box.tsx", "src/app/[locale]/(app)/layout.tsx", "src/app/[locale]/(marketing)/layout.tsx"]) {
    expect(readFileSync(file, "utf8"), file).not.toMatch(/search-tickers|instrumentUniverse/);
  }
});
