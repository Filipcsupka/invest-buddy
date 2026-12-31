import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export type Bucket = { tokens: number; at: number };
export type Limiter = { take(key: string, now?: number, cost?: number, reserve?: number): { ok: boolean; retryAfter: number }; available(key: string, now?: number): number };

/** In-memory token bucket. Per process: counters reset on restart and are per replica. */
export function createLimiter({ perMinute, maxKeys = 10_000 }: { perMinute: number; maxKeys?: number }): Limiter {
  const buckets = new Map<string, Bucket>();
  const rate = perMinute / 60_000;
  const available = (key: string, now = Date.now()) => {
    const old = buckets.get(key);
    return old ? Math.min(perMinute, old.tokens + (now - old.at) * rate) : perMinute;
  };
  return {
    available,
    take(key, now = Date.now(), cost = 1, reserve = 0) {
      const tokens = available(key, now);
      buckets.delete(key); // reinsert so Map order is least recently used first
      if (tokens < 1 + reserve) {
        buckets.set(key, { tokens, at: now });
        return { ok: false, retryAfter: Math.max(1, Math.ceil((1 + reserve - tokens) / rate / 1000)) };
      }
      buckets.set(key, { tokens: tokens - cost, at: now });
      while (buckets.size > maxKeys) buckets.delete(buckets.keys().next().value as string);
      return { ok: true, retryAfter: 0 };
    },
  };
}

const salt = process.env.RATE_LIMIT_SECRET || randomBytes(16).toString("hex");

/** Traefik appends the peer address to x-forwarded-for, so count hops from the right; entries a client adds on the left are ignored. */
export function clientKey(headers: Headers, hops = Number(process.env.RATE_LIMIT_TRUSTED_HOPS ?? 1)): string {
  const parts = (headers.get("x-forwarded-for") ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  const ip = parts[Math.max(0, parts.length - Math.max(1, hops))] ?? headers.get("x-real-ip") ?? "unknown";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 24);
}

export function rateLimitExempt(pathname: string, headers: Headers): boolean {
  if (pathname === "/api/health") return true;
  if (!pathname.startsWith("/api/ingest/") || !process.env.INGEST_TOKEN) return false;
  const header = headers.get("authorization");
  const supplied = header?.startsWith("Bearer ") ? header.slice(7) : "";
  const providedHash = createHash("sha256").update(supplied).digest();
  const expectedHash = createHash("sha256").update(process.env.INGEST_TOKEN).digest();
  return timingSafeEqual(providedHash, expectedHash) && supplied.length > 0;
}

function intEnv(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

let pages: Limiter | undefined;
let routerFetches: Limiter | undefined;
let aggregate: Limiter | undefined;
let api: Limiter | undefined;

const AGGREGATE_HEADROOM = 0.1;

function takeFromAll(limits: { limiter: Limiter; reserve?: number }[], key: string, now?: number): number | undefined {
  const refused = limits.map(({ limiter, reserve }) => limiter.take(key, now, 0, reserve)).filter((result) => !result.ok);
  if (refused.length) return Math.max(...refused.map((result) => result.retryAfter));
  for (const { limiter } of limits) limiter.take(key, now);
  return undefined;
}

export const routerFetch = (headers: Headers) => headers.get("sec-fetch-dest") === "empty";

/** Seconds to wait when the caller is over the limit, otherwise undefined. RATE_LIMIT=off disables. */
export function rateLimitRetryAfter(request: { nextUrl: { pathname: string }; headers: Headers }, now?: number): number | undefined {
  if (process.env.RATE_LIMIT === "off") return undefined;
  const { pathname } = request.nextUrl;
  if (rateLimitExempt(pathname, request.headers)) return undefined;
  const pageAllowance = intEnv("RATE_LIMIT_PAGES_PER_MIN", 120);
  pages ??= createLimiter({ perMinute: pageAllowance });
  routerFetches ??= createLimiter({ perMinute: pageAllowance });
  const headroom = Math.ceil(pageAllowance * AGGREGATE_HEADROOM);
  aggregate ??= createLimiter({ perMinute: pageAllowance + headroom });
  api ??= createLimiter({ perMinute: intEnv("RATE_LIMIT_API_PER_MIN", 60) });
  const key = clientKey(request.headers);
  if (pathname.startsWith("/api/")) return takeFromAll([{ limiter: api }], key, now);
  if (!routerFetch(request.headers)) return takeFromAll([{ limiter: pages }, { limiter: aggregate }], key, now);
  const documentReserve = Math.min(headroom, Math.floor(pages.available(key, now)));
  return takeFromAll([{ limiter: routerFetches }, { limiter: aggregate, reserve: documentReserve }], key, now);
}

/** Returns a 429 response when the caller is over the limit, otherwise undefined. */
export function rateLimit(request: { nextUrl: { pathname: string }; headers: Headers }, now?: number): Response | undefined {
  const retryAfter = rateLimitRetryAfter(request, now);
  if (retryAfter === undefined) return undefined;
  const headers = { "retry-after": String(retryAfter), "cache-control": "no-store" };
  return request.nextUrl.pathname.startsWith("/api/")
    ? Response.json({ error: "Too many requests" }, { status: 429, headers })
    : new Response("Too many requests. Try again shortly. / Príliš veľa požiadaviek. Skúste to znova o chvíľu.", { status: 429, headers: { ...headers, "content-type": "text/plain; charset=utf-8" } });
}

/** Test hook: drop counters. */
export function resetRateLimits(): void { pages = undefined; routerFetches = undefined; aggregate = undefined; api = undefined; }
