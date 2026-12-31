import { readFileSync } from "node:fs";
import { afterEach, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { resetRateLimits } from "@/security/rate-limit";
import { CUSTOMER_SESSION_COOKIE, hasCustomerCookie } from "@/auth/cookie";
import { canUseVendorData, requireFeature } from "./viewer";

const saved = { privateUse: process.env.EODHD_PRIVATE_USE, licence: process.env.VENDOR_DISPLAY_LICENSE, auth: process.env.AUTH };
afterEach(() => {
  resetRateLimits();
  for (const [name, value] of [["EODHD_PRIVATE_USE", saved.privateUse], ["VENDOR_DISPLAY_LICENSE", saved.licence], ["AUTH", saved.auth]] as const) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});

it("keeps customer responses private and the public shell shareable", async () => {
  process.env.AUTH = "on";
  const cookie = `${CUSTOMER_SESSION_COOKIE}=forged`;
  for (const path of ["/en", "/en/account", "/api/auth/get-session"]) {
    const response = await proxy(new NextRequest(`https://example.test${path}`, { headers: { cookie } }));
    expect(response.headers.get("cache-control"), path).toBe("private, no-store");
    expect(response.headers.get("vary"), path).toContain("Cookie");
  }
  for (const path of ["/en", "/en/scanner", "/en/methodology"]) {
    const publicResponse = await proxy(new NextRequest(`https://example.test${path}`, { headers: { cookie: "theme=dark" } }));
    expect(publicResponse.headers.get("cache-control"), path).toBeNull();
  }
});

const marketingPages = ["/en", "/sk", "/en/pricing", "/sk/pricing", "/en/reset", "/sk/reset"];

it.each(marketingPages)("leaves the cache rule of %s to the page for a visitor and keeps it private for a customer", async (path) => {
  process.env.AUTH = "on";
  for (const headers of [{ cookie: "theme=dark" }, { accept: "text/html", "sec-fetch-dest": "document" }, {}] as Record<string, string>[]) {
    const response = await proxy(new NextRequest(`https://example.test${path}`, { headers }));
    expect(response.headers.get("cache-control")).toBeNull();
    expect(response.headers.get("set-cookie")).toBeNull();
  }
  const customer = await proxy(new NextRequest(`https://example.test${path}`, { headers: { cookie: `${CUSTOMER_SESSION_COOKIE}=forged` } }));
  expect(customer.headers.get("cache-control")).toBe("private, no-store");
  expect(customer.headers.get("vary")).toContain("Cookie");
});

it("marks no page as public", async () => {
  process.env.AUTH = "on";
  for (const path of ["/", ...marketingPages, "/en/methodology", "/en/legal/terms", "/en/sign-in", "/en/plus-preview", "/en/dashboard", "/en/stocks", "/en/account"]) {
    expect((await proxy(new NextRequest(`https://example.test${path}`))).headers.get("cache-control") ?? "", path).not.toMatch(/public|s-maxage/);
  }
});

it("sends no request ID with a prefetch or a site card that a cache may share, and always hands the ID to the page", async () => {
  process.env.AUTH = "on";
  const load = { accept: "text/html", "sec-fetch-dest": "document" };
  const call = (path: string, headers: Record<string, string> = {}) => proxy(new NextRequest(`https://example.test${path}`, { headers: { "x-request-id": "page-12345678", ...headers } }));
  for (const path of [...marketingPages, "/en/methodology", "/en/opengraph-image", "/sk/opengraph-image"]) {
    for (const headers of [{ accept: "*/*", "sec-fetch-dest": "empty", "sec-fetch-mode": "cors" }, {}, ...(path.endsWith("/opengraph-image") ? [load] : [])] as Record<string, string>[]) {
      const shareable = await call(path, headers);
      expect(shareable.status, path).toBe(200);
      expect(shareable.headers.get("x-request-id"), path).toBeNull();
      expect(shareable.headers.get("server-timing"), path).toBeNull();
      expect(shareable.headers.get("x-middleware-request-x-request-id"), path).toBe("page-12345678");
    }
  }
  for (const response of [await call("/en/dashboard"), await call("/en/pricing", load), await call("/en/pricing", { cookie: `${CUSTOMER_SESSION_COOKIE}=forged` })]) {
    expect(response.headers.get("x-request-id")).toBe("page-12345678");
    expect(response.headers.get("server-timing")).toContain("page-12345678");
  }
});

it("renders the marketing pages from sources that never read the request of one viewer", () => {
  const sources = [
    "src/app/[locale]/layout.tsx", "src/app/[locale]/(marketing)/layout.tsx", "src/app/[locale]/(marketing)/page.tsx", "src/app/[locale]/(marketing)/pricing/page.tsx",
    "src/app/[locale]/(marketing)/reset/page.tsx", "src/components/nav-top.tsx", "src/components/analytics.tsx", "src/components/json-ld.tsx", "src/i18n/metadata.ts", "src/analytics/config.ts",
  ];
  for (const file of sources) expect(readFileSync(file, "utf8"), file).not.toMatch(/next\/headers|cookies\(|getViewer|viewerFromHeaders|searchParams/);
  for (const page of sources.slice(2, 5)) expect(readFileSync(page, "utf8"), page).toContain('"use cache";');
});

it("recognises every customer cookie name and nothing else", () => {
  expect(hasCustomerCookie("__Host-ib_session=a.b")).toBe(true);
  expect(hasCustomerCookie("theme=dark; __Host-ib_session_data=x")).toBe(true);
  expect(hasCustomerCookie("ib_session=a.b")).toBe(true);
  expect(hasCustomerCookie("__Host-owner_session=x; theme=dark")).toBe(false);
  expect(hasCustomerCookie("not_ib_session=x")).toBe(false);
  expect(hasCustomerCookie(null)).toBe(false);
});

it("does not grant owner or vendor access from a customer cookie", async () => {
  process.env.EODHD_PRIVATE_USE = "on";
  process.env.VENDOR_DISPLAY_LICENSE = "off";
  const response = await proxy(new NextRequest("https://example.test/en/stocks", { headers: { cookie: `${CUSTOMER_SESSION_COOKIE}=forged` } }));
  expect(response.status).toBe(401);
  expect(canUseVendorData({ tier: "admin", preview: false, owner: false })).toBe(false);
  expect(canUseVendorData({ tier: "free", preview: false, owner: true })).toBe(true);
  const upgrade = requireFeature({ tier: "free", preview: false, userId: "1" }, "csv-export");
  expect(upgrade?.status).toBe(403);
  expect(upgrade?.headers.get("cache-control")).toBe("private, no-store");
  expect(requireFeature({ tier: "free", preview: false }, "csv-export")?.status).toBe(401);
  expect(requireFeature({ tier: "paid", preview: false, userId: "1" }, "csv-export")).toBeNull();
});
