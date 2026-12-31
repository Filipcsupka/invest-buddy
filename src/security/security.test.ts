import { afterEach, expect, it } from "vitest";
import { clientKey, createLimiter, rateLimit, rateLimitExempt, resetRateLimits } from "./rate-limit";
import { contentSecurityPolicy, securityHeaders } from "./headers";

const req = (path: string, headers: Record<string, string> = {}) => ({ nextUrl: { pathname: path }, headers: new Headers(headers) });
const originalIngestToken = process.env.INGEST_TOKEN;
afterEach(() => { resetRateLimits(); delete process.env.RATE_LIMIT; delete process.env.RATE_LIMIT_PAGES_PER_MIN; delete process.env.RATE_LIMIT_API_PER_MIN; if (originalIngestToken === undefined) delete process.env.INGEST_TOKEN; else process.env.INGEST_TOKEN = originalIngestToken; });

it("sets frame-ancestors, referrer and permissions policy; HSTS only in production", () => {
  const prod = Object.fromEntries(securityHeaders(true).map((h) => [h.key, h.value]));
  expect(prod["Content-Security-Policy"]).toBeUndefined();
  expect(contentSecurityPolicy(false, null)).toContain("frame-ancestors 'none'");
  expect(contentSecurityPolicy(false, null)).toContain("object-src 'none'");
  expect(contentSecurityPolicy(false, null)).not.toContain("unsafe-eval");
  expect(prod["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
  expect(prod["Permissions-Policy"]).toContain("camera=()");
  expect(prod["X-Content-Type-Options"]).toBe("nosniff");
  expect(prod["Strict-Transport-Security"]).toMatch(/^max-age=\d+$/);
  const dev = Object.fromEntries(securityHeaders(false).map((h) => [h.key, h.value]));
  expect(dev["Strict-Transport-Security"]).toBeUndefined();
  expect(contentSecurityPolicy(true)).toContain("unsafe-eval");
});

it("allows a burst, refuses the next call with Retry-After, refills over time", () => {
  const limiter = createLimiter({ perMinute: 2 });
  expect(limiter.take("a", 0).ok).toBe(true);
  expect(limiter.take("a", 0).ok).toBe(true);
  const denied = limiter.take("a", 0);
  expect(denied).toEqual({ ok: false, retryAfter: 30 });
  expect(limiter.take("b", 0).ok).toBe(true);
  expect(limiter.take("a", 30_000).ok).toBe(true);
});

it("caps stored keys and evicts the least recently used", () => {
  const limiter = createLimiter({ perMinute: 1, maxKeys: 2 });
  limiter.take("a", 0); limiter.take("b", 0); limiter.take("c", 0);
  expect(limiter.take("a", 0).ok).toBe(true); // a was evicted, fresh bucket
  expect(limiter.take("c", 0).ok).toBe(false); // c kept its spent bucket
});

it("hashes the client IP and ignores forged left-side x-forwarded-for entries", () => {
  const key = clientKey(new Headers({ "x-forwarded-for": "6.6.6.6, 9.9.9.9" }), 1);
  expect(key).toBe(clientKey(new Headers({ "x-forwarded-for": "7.7.7.7, 9.9.9.9" }), 1));
  expect(key).not.toBe(clientKey(new Headers({ "x-forwarded-for": "9.9.9.9, 8.8.8.8" }), 1));
  expect(key).not.toContain("9.9.9.9");
});

it("exempts health and authenticated ingest only", () => {
  process.env.INGEST_TOKEN = "secret";
  expect(rateLimitExempt("/api/health", new Headers())).toBe(true);
  expect(rateLimitExempt("/api/ingest/scan", new Headers({ authorization: "Bearer secret" }))).toBe(true);
  expect(rateLimitExempt("/api/ingest/scan", new Headers({ authorization: "Bearer invalid" }))).toBe(false);
  expect(rateLimitExempt("/api/ingest/scan", new Headers())).toBe(false);
  expect(rateLimitExempt("/en/dashboard", new Headers({ authorization: "Bearer secret" }))).toBe(false);
  delete process.env.INGEST_TOKEN;
  expect(rateLimitExempt("/api/ingest/scan", new Headers({ authorization: "Bearer secret" }))).toBe(false);
});

it("limits a bad-token ingest flood while leaving authenticated ingest unthrottled", () => {
  process.env.INGEST_TOKEN = "secret";
  process.env.RATE_LIMIT_API_PER_MIN = "2";
  const path = "/api/ingest/scan";
  const headers = { authorization: "Bearer invalid", "x-forwarded-for": "10.0.0.1" };
  expect(rateLimit(req(path, headers), 0)).toBeUndefined();
  expect(rateLimit(req(path, headers), 0)).toBeUndefined();
  expect(rateLimit(req(path, headers), 0)?.status).toBe(429);
  expect(rateLimit(req(path, { ...headers, authorization: "Bearer secret" }), 0)).toBeUndefined();
  expect(rateLimit(req(path, { ...headers, authorization: "Bearer secret" }), 0)).toBeUndefined();
});

it("returns 429 with Retry-After for pages and JSON for api, and honours off", async () => {
  process.env.RATE_LIMIT_PAGES_PER_MIN = "1"; process.env.RATE_LIMIT_API_PER_MIN = "1";
  const h = { "x-forwarded-for": "1.1.1.1" };
  expect(rateLimit(req("/en/dashboard", h), 0)).toBeUndefined();
  const page = rateLimit(req("/en/dashboard", h), 0)!;
  expect(page.status).toBe(429);
  expect(Number(page.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(rateLimit(req("/api/x", h), 0)).toBeUndefined();
  const api = rateLimit(req("/api/x", h), 0)!;
  expect(api.status).toBe(429);
  expect(await api.json()).toEqual({ error: "Too many requests" });
  process.env.RATE_LIMIT = "off";
  expect(rateLimit(req("/en/dashboard", h), 0)).toBeUndefined();
});

const router = { "sec-fetch-dest": "empty", "sec-fetch-mode": "cors", accept: "*/*" };
const document = { "sec-fetch-dest": "document", accept: "text/html" };

it("caps router fetches at the page allowance and always leaves the headroom for a document load", () => {
  process.env.RATE_LIMIT_PAGES_PER_MIN = "20";
  const address = { "x-forwarded-for": "4.4.4.4" };
  for (let i = 0; i < 20; i += 1) expect(rateLimit(req("/en/pricing", { ...address, ...router }), 0), `router ${i}`).toBeUndefined();
  expect(rateLimit(req("/en/pricing", { ...address, ...router }), 0)?.status).toBe(429);
  expect(rateLimit(req("/en/pricing", { ...address, ...document }), 0)).toBeUndefined();
  expect(rateLimit(req("/en/pricing", address), 0)).toBeUndefined();
  expect(rateLimit(req("/en/pricing", { ...address, ...document }), 0)?.status).toBe(429);
  expect(rateLimit(req("/en/pricing", { "x-forwarded-for": "4.4.4.5", ...document }), 0)).toBeUndefined();
});

it.each([[20, 22], [120, 132]])("bounds documents and router fetches together: allowance %i answers %i requests in any mix", (allowance, bound) => {
  process.env.RATE_LIMIT_PAGES_PER_MIN = String(allowance);
  for (const [address, mix] of [["7.7.7.1", [router, document]], ["7.7.7.2", [document, document, router]], ["7.7.7.3", [router, router, router, document]]] as const) {
    let served = 0;
    for (let i = 0; i < allowance * 4; i += 1) if (!rateLimit(req("/en/pricing", { "x-forwarded-for": address, ...mix[i % mix.length] }), 0)) served += 1;
    expect(served, address).toBe(bound);
  }
});

it("keeps the document limit at the page allowance and spends nothing on a refused request", () => {
  process.env.RATE_LIMIT_PAGES_PER_MIN = "10";
  const address = { "x-forwarded-for": "8.8.8.1" };
  for (let i = 0; i < 10; i += 1) expect(rateLimit(req("/en/pricing", { ...address, ...document }), 0)).toBeUndefined();
  for (let i = 0; i < 5; i += 1) expect(rateLimit(req("/en/pricing", { ...address, ...document }), 0)?.status).toBe(429);
  expect(rateLimit(req("/en/pricing", { ...address, ...router }), 0)).toBeUndefined();
  const refused = rateLimit(req("/en/pricing", { ...address, ...router }), 0);
  expect(refused?.status).toBe(429);
  expect(Number(refused?.headers.get("retry-after"))).toBe(6);
  expect(rateLimit(req("/en/pricing", { ...address, ...router }), 12_000)).toBeUndefined();
});

it.each([[20, 2], [120, 12]])("leaves a mixed burst enough of the aggregate to serve the click as a document: allowance %i keeps %i", (allowance, headroom) => {
  process.env.RATE_LIMIT_PAGES_PER_MIN = String(allowance);
  for (const documents of [0, headroom, allowance / 2, allowance - headroom, allowance - 1]) {
    const address = { "x-forwarded-for": `7.7.8.${documents}` };
    for (let i = 0; i < documents; i += 1) expect(rateLimit(req("/en/pricing", { ...address, ...document }), 0)).toBeUndefined();
    let prefetches = 0;
    while (!rateLimit(req("/en/stocks", { ...address, ...router }), 0)) prefetches += 1;
    const left = Math.min(headroom, allowance - documents);
    expect(prefetches, `${documents} documents`).toBe(allowance + headroom - documents - left);
    expect(rateLimit(req("/en/stocks", { ...address, ...router }), 0)?.status).toBe(429);
    for (let i = 0; i < left; i += 1) expect(rateLimit(req("/en/stocks", { ...address, ...document }), 0), `${documents} documents, click ${i}`).toBeUndefined();
    expect(rateLimit(req("/en/stocks", { ...address, ...document }), 0)?.status).toBe(429);
  }
});

it("counts API calls apart from the page budget", () => {
  process.env.RATE_LIMIT_PAGES_PER_MIN = "1";
  process.env.RATE_LIMIT_API_PER_MIN = "3";
  const address = { "x-forwarded-for": "8.8.8.2", ...router };
  for (let i = 0; i < 3; i += 1) expect(rateLimit(req("/api/me", address), 0)).toBeUndefined();
  expect(rateLimit(req("/api/me", address), 0)?.status).toBe(429);
  expect(rateLimit(req("/en/pricing", address), 0)).toBeUndefined();
});

it("does not rely on router headers that Next removes before the proxy runs", () => {
  process.env.RATE_LIMIT_PAGES_PER_MIN = "1";
  const stripped = { "x-forwarded-for": "6.6.6.6", "next-router-prefetch": "1", "next-router-segment-prefetch": "/_tree", rsc: "1" };
  expect(rateLimit(req("/en/pricing", stripped), 0)).toBeUndefined();
  expect(rateLimit(req("/en/pricing", { "x-forwarded-for": "6.6.6.6" }), 0)?.status).toBe(429);
});

it("adds the analytics origin to script-src and connect-src only when analytics is configured", () => {
  const off = contentSecurityPolicy(false, null);
  expect(off).toContain("connect-src 'self';");
  expect(off).not.toContain("stats.example.org");
  const on = contentSecurityPolicy(false, { scriptSrc: "https://stats.example.org/js/script.js" });
  expect(on).toContain("script-src 'self' 'unsafe-inline' https://stats.example.org;");
  expect(on).toContain("connect-src 'self' https://stats.example.org;");
  expect(on).not.toContain("stats.example.org/js");
});
