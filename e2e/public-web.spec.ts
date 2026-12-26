import { expect, test } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";

for (const [locale, path, title, action] of [
  ["en", "nonexistent", "Page not found", "Open the dashboard"],
  ["sk", "neexistuje", "Stránka sa nenašla", "Otvoriť prehľad"],
] as const) {
  test(`unknown ${locale} route renders localized 404`, async ({ request }) => {
    const response = await request.get(`/${locale}/${path}`);
    expect(response.status()).toBe(404);
    const html = await response.text();
    expect(html).toContain(`<html lang="${locale}">`);
    expect(html).toContain("<strong>InvestBuddy</strong>");
    expect(html).toContain(title);
    expect(html).toContain(action);
  });
}

for (const locale of ["en", "sk"] as const) {
  test(`company link preview image resolves (${locale})`, async ({ request }) => {
    const page = await request.get(`/${locale}/company/NVDA`);
    expect(page.status()).toBe(200);
    const html = await page.text();
    const images = ["og:image", "twitter:image"].map((name) => new RegExp(`<meta (?:property|name)="${name}" content="([^"]+)"`).exec(html)?.[1].replaceAll("&amp;", "&"));
    for (const image of images) {
      expect(image).toBeTruthy();
      const url = new URL(image!);
      expect(url.pathname.startsWith(`/${locale}/company/NVDA/opengraph-image`)).toBe(true);
      const response = await request.get(`${url.pathname}${url.search}`);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain("image/png");
    }
  });
}

const browserDocument = { accept: "text/html", "sec-fetch-dest": "document" };

test("/en/etf answers a visitor with HTTP 200", async ({ request }) => {
  const response = await request.get("/en/etf", { maxRedirects: 0, headers: browserDocument });
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain('<html lang="en"');
});

for (const path of ["/en/etf/track-record", "/sk/etf/track-record", "/en/account", "/sk/account"]) {
  test(`${path} answers a visitor with HTTP 404`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0, headers: browserDocument });
    expect(response.status()).toBe(404);
    expect(await response.text()).toContain(`<html lang="${path.slice(1, 3)}">`);
  });
}

test.describe("waitlist result pages without a store", () => {
  test.describe.configure({ mode: "default" });
  let server: ChildProcess;
  let origin: string;

  test.beforeAll(async ({ request }) => {
    const probe = createServer().listen(0, "127.0.0.1");
    await once(probe, "listening");
    const address = probe.address();
    const port = typeof address === "object" && address ? address.port : 0;
    probe.close();
    await once(probe, "close");
    origin = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, [".next/standalone/server.js"], {
      stdio: "ignore",
      env: { ...process.env, DATA_MODE: "fixture", NODE_ENV: "production", DATABASE_URL: "", HOSTNAME: "127.0.0.1", PORT: String(port), RATE_LIMIT: "off", WAITLIST: "on" },
    });
    await expect.poll(() => request.get(`${origin}/favicon.svg`).then((response) => response.status(), () => 0), { timeout: 30_000 }).toBe(200);
  });

  test.afterAll(() => { server.kill(); });

  for (const path of ["/en/waitlist/confirm?token=x", "/sk/waitlist/confirm?result=confirmed", "/en/waitlist/unsubscribe?token=x", "/sk/waitlist/unsubscribe?result=unsubscribed"]) {
    test(`${path} answers with HTTP 404`, async ({ request }) => {
      const response = await request.get(`${origin}${path}`, { maxRedirects: 0, headers: browserDocument });
      expect(response.status()).toBe(404);
      expect(await response.text()).toContain(`<html lang="${path.slice(1, 3)}">`);
    });
  }
});

test("missing ETF keys, invalid tabs and excess holdings pages answer the owner with HTTP 404", async ({ playwright }) => {
  test.skip(!process.env.E2E_DATABASE_URL, "needs the owner server");
  const origin = `http://localhost:${Number(process.env.E2E_PORT ?? 3100) + 1}`;
  const owner = await playwright.request.newContext({ baseURL: origin });
  try {
    const signIn = await owner.post("/api/auth/sign-in/email", { headers: { origin }, data: { email: process.env.E2E_OWNER_EMAIL, password: process.env.E2E_OWNER_PASSWORD, callbackURL: "/en/dashboard" } });
    expect(signIn.status()).toBe(200);
    for (const locale of ["en", "sk"]) {
      const catalog = await owner.get(`/${locale}/etf`, { headers: browserDocument });
      expect(catalog.status()).toBe(200);
      const fund = new RegExp(`/${locale}/etf/fund/[^"/?#]+`).exec(await catalog.text())?.[0];
      expect(fund).toBeTruthy();
      for (const [path, status] of [
        [fund!, 200], [`${fund}/holdings`, 200], [`/${locale}/etf/fund/MISSING`, 404], [`/${locale}/etf/fund/MISSING/overview`, 404], [`/${locale}/etf/MISSING`, 404],
        [`${fund}/scores`, 404], [`${fund}/holdings?page=999`, 404], [`${fund}/holdings?page=5000`, 404],
      ] as const) {
        const response = await owner.get(path, { maxRedirects: 0, headers: browserDocument });
        expect(response.status(), path).toBe(status);
        expect(await response.text(), path).toContain(`<html lang="${locale}"`);
      }
    }
  } finally {
    await owner.dispose();
  }
});

for (const locale of ["en", "sk"] as const) {
  test(`/${locale}/opens-soon?page=stocks redirects with HTTP 308`, async ({ request }) => {
    const response = await request.get(`/${locale}/opens-soon?page=stocks`, { maxRedirects: 0, headers: browserDocument });
    expect(response.status()).toBe(308);
    expect(new URL(response.headers().location, "http://localhost").pathname).toBe(`/${locale}/plus-preview`);
    expect(new URL(response.headers().location, "http://localhost").search).toBe("?page=stocks");
    const followed = await request.get(`/${locale}/opens-soon?page=stocks`, { headers: browserDocument });
    expect(followed.status()).toBe(200);
    expect(new URL(followed.url()).pathname).toBe(`/${locale}/plus-preview`);
  });
}

for (const path of ["/en", "/sk", "/en/pricing", "/sk/pricing", "/en/reset", "/sk/reset", "/en/methodology", "/en/dashboard", "/en/stocks", "/en/sign-in"]) {
  test(`${path} is not kept by a shared cache`, async ({ request }) => {
    for (const headers of [browserDocument, { ...browserDocument, cookie: "__Host-ib_session=forged" }, { ...browserDocument, "user-agent": "facebookexternalhit/1.1" }]) {
      const response = await request.get(path, { headers });
      expect(response.status()).toBe(200);
      expect(response.headers()["cache-control"]).toMatch(/private|no-store/);
      expect(response.headers()["cache-control"]).not.toMatch(/public|s-maxage/);
      expect(response.headers()["set-cookie"]).toBeUndefined();
    }
  });
}

for (const path of ["/en", "/sk/pricing"]) {
  test(`${path} gives a link-preview crawler its metadata in the head`, async ({ request }) => {
    const html = await (await request.get(path, { headers: { accept: "text/html", "user-agent": "facebookexternalhit/1.1" } })).text();
    const head = html.slice(0, html.indexOf("</head>"));
    expect(head).toContain("<title>");
    expect(head).toContain('property="og:title"');
  });
}

test("no publicly cacheable response carries a request ID, and a page document does", async ({ request }) => {
  expect((await request.get("/en/pricing", { headers: browserDocument })).headers()["server-timing"]).toContain("rid;desc=");
  const segment = { rsc: "1", "next-router-prefetch": "1", "next-router-segment-prefetch": "/_tree" };
  let shareable = 0;
  for (const [path, headers] of [
    ["/en", browserDocument], ["/en/pricing", browserDocument], ["/en/opengraph-image", {}], ["/sk/opengraph-image", {}], ["/en/pricing", segment], ["/en/methodology", segment], ["/en/dashboard", segment],
  ] as const) {
    const response = await request.get(path, { headers });
    if (!/public|s-maxage/.test(response.headers()["cache-control"] ?? "")) continue;
    shareable += 1;
    expect(response.headers()["x-request-id"], path).toBeUndefined();
    expect(response.headers()["server-timing"], path).toBeUndefined();
  }
  expect(shareable).toBeGreaterThanOrEqual(4);
});

test("font and favicon responses have long-lived cache headers", async ({ request }) => {
  const font = await request.get("/fonts/inter-latin-wght-normal.woff2");
  expect(font.status()).toBe(200);
  expect(font.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
  const favicon = await request.get("/favicon.svg");
  expect(favicon.status()).toBe(200);
  expect(favicon.headers()["cache-control"]).toBe("public, max-age=86400");
});
