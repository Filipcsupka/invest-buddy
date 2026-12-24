import { NextResponse, type NextRequest } from "next/server";
import { instrumentForTicker } from "@/data/store";
import { designViewEnabled, flags } from "@/config/flags";
import { areaAccess, areaOfPath, marketArea } from "@/viewer/area-access";
import { PREVIEW_HEADER, canOpenFunds, canSeeStockData, isOwner, resolveViewer, stockRoutesGated } from "@/viewer/viewer";
import { withContentSecurityPolicy } from "@/security/headers";
import { rateLimit, rateLimitRetryAfter } from "@/security/rate-limit";
import { writeHttpLog } from "@/app/api/ingest/request-log";
import { resolveRequestId } from "@/app/request-id";
import { statusPage } from "@/app/status-page";
import { isEtfDataPath } from "@/components/etf/tabs";
import { etfPageExists } from "@/app/[locale]/(app)/etf/fund/availability";
import { waitlistStore } from "@/app/[locale]/(marketing)/waitlist/store";
import { FUND_DATA_SECTIONS, PAGE_GATED_SECTIONS, PRIVATE_DATA_SECTIONS } from "@/app/private-data-routes";
import { hasCustomerCookie } from "@/auth/cookie";
import type { Viewer } from "@/viewer/viewer";
import { marketSection, marketsViewable } from "@/markets/gate";

const privateDataSections = new Set<string>(PRIVATE_DATA_SECTIONS);
const fundDataSections = new Set<string>(FUND_DATA_SECTIONS);
const pageGatedSections = new Set<string>(PAGE_GATED_SECTIONS);
const sampleIndexedSections = new Set(["dashboard", "stocks", "heatmap", "track-record", "company", "insiders"]);
const privateHeaders = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

/** Next.js client navigations and prefetches send these; a browser page load sends Accept text/html or Sec-Fetch-Dest document. */
const routerRequest = (h: Headers) => h.has("rsc") || h.has("next-router-prefetch") || h.has("next-router-state-tree");
const documentRequest = (h: Headers) => !routerRequest(h) && (h.get("sec-fetch-dest") === "document" || Boolean(h.get("accept")?.includes("text/html")));
/** Anything a browser sends. */
const browserRequest = (h: Headers) => routerRequest(h) || documentRequest(h) || h.has("sec-fetch-dest") || h.has("sec-fetch-mode");

/**
 * Next rejects a relative Location from the proxy ("Invalid URL", a 500). Resolve the path against the request URL; Next turns a
 * same-origin Location back into a relative one before it leaves the server, so the bind address does not leak.
 */
const sameOrigin = (request: NextRequest, path: string) => new URL(path, request.nextUrl).toString();

/**
 * The viewer behind a live customer session (signature, expiry, user row), or null. A forged or expired cookie, or the readable
 * ib_signed_in hint alone, is anonymous. Runs only for gated routes and for redirects, never on allowed public requests; an unsigned
 * cookie fails before any database read. The owner is the viewer with `owner` set (user id in OWNER_USER_IDS), never a hint.
 */
async function sessionViewer(headers: Headers): Promise<Viewer | null> {
  if (!flags().AUTH || !hasCustomerCookie(headers.get("cookie"))) return null;
  try {
    const { viewerFromHeaders } = await import("@/viewer/get-viewer");
    const trusted = new Headers(headers);
    trusted.delete(PREVIEW_HEADER);
    const viewer = await viewerFromHeaders(trusted);
    return viewer.userId ? viewer : null;
  } catch {
    return null;
  }
}

/**
 * The answer for a gated route the visitor may not open. Non-browser clients (curl, scripts) get a plain 401, never a Basic challenge. A browser page load
 * goes to sign-in, or to the "opens soon" page for a signed-in customer. Prefetches and fetches get a plain 401 with no challenge header.
 * Locations are relative so the proxy host never leaks into them.
 */
async function denied(request: NextRequest, locale: string, section: string, signedIn: boolean): Promise<NextResponse> {
  const h = request.headers;
  if (!browserRequest(h)) return new NextResponse(null, { status: 401, headers: privateHeaders });
  if (!documentRequest(h)) return new NextResponse(null, { status: 401, headers: privateHeaders });
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  const location = signedIn ? `/${locale}/opens-soon?page=${encodeURIComponent(section)}` : `/${locale}/sign-in?mode=sign-in&next=${encodeURIComponent(next)}`;
  return new NextResponse(null, { status: 307, headers: { ...privateHeaders, Location: sameOrigin(request, location) } });
}

/** Resolve unavailable pages before a streamed layout can commit a 200 response. */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // The CSP depends on ANALYTICS_*, so it is set here per request and not in next.config.ts, which runs at build time.
  if (pathname !== "/" && !/^\/(en|sk)(\/|$)/.test(pathname) && !pathname.startsWith("/api/")) return withContentSecurityPolicy(NextResponse.next());
  return withContentSecurityPolicy(await handle(request));
}

async function handle(request: NextRequest) {
  // A customer cookie never grants anything here; it only marks the response as per-user so shared caches skip it.
  const customerCookie = hasCustomerCookie(request.headers.get("cookie"));
  // The owner is decided by the session (user id in OWNER_USER_IDS), read once and only when a gate or ?view=free needs it.
  let viewerRead: Promise<Viewer | null> | undefined;
  const viewer = () => (viewerRead ??= sessionViewer(request.headers));
  const ownerRequest = async () => (await viewer())?.owner === true;
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const response = (rateLimit(request) as NextResponse | undefined) ?? NextResponse.next();
    if (customerCookie || request.nextUrl.pathname.startsWith("/api/auth/")) {
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("Vary", "Cookie");
      response.headers.set("X-Robots-Tag", "noindex");
    }
    return response;
  }
  const start = performance.now();
  const requestId = resolveRequestId(request.headers);
  const retryAfter = rateLimitRetryAfter(request);
  if (retryAfter !== undefined) return statusPage("rateLimited", 429, request.nextUrl.pathname.split("/")[1] === "sk" ? "sk" : "en", requestId, retryAfter);
  const incoming = new Headers(request.headers);
  // No credential header is trusted past this point; pages read the session cookie.
  incoming.delete("authorization");
  incoming.set("x-request-id", requestId);
  incoming.set("x-request-start-ms", String(Date.now()));
  // Never trust a client-sent preview header. Only an admin request with ?view=free gets one; resolveViewer ignores it for others.
  incoming.delete(PREVIEW_HEADER);
  const previewParam = request.nextUrl.searchParams.get("view");
  const previewing = previewParam === "free" && resolveViewer(flags(), "free", await ownerRequest()).preview;
  if (previewing) incoming.set(PREVIEW_HEADER, "free");
  const [, locale, section, ticker] = request.nextUrl.pathname.split("/");
  const featureFlags = flags();
  const pageViewer = async (): Promise<Viewer> => {
    const who = (await viewer()) ?? resolveViewer(featureFlags);
    return previewing ? { ...who, tier: "free", preview: true } : who;
  };
  const privateDataRoute = privateDataSections.has(section);
  if (section === "forex" || section === "crypto") return withPrivate(statusPage("notFound", 404, locale === "sk" ? "sk" : "en", requestId));
  if (section === "insiders" && !featureFlags.INSIDERS_PAGE) return withPrivate(statusPage("notFound", 404, locale === "sk" ? "sk" : "en", requestId));
  if ((section === "scanner" || section === "portfolio") && (locale === "en" || locale === "sk")) {
    const response = NextResponse.redirect(sameOrigin(request, section === "scanner" ? `/${locale}/stocks${request.nextUrl.search}` : `/${locale}/dashboard`), 308);
    response.headers.set("X-Robots-Tag", "noindex");
    response.headers.set("x-request-id", requestId);
    return response;
  }
  if (section === "opens-soon" && (locale === "en" || locale === "sk")) {
    const page = request.nextUrl.searchParams.get("page");
    const response = NextResponse.redirect(sameOrigin(request, `/${locale}/plus-preview${page ? `?page=${encodeURIComponent(page)}` : ""}`), 308);
    response.headers.set("X-Robots-Tag", "noindex");
    response.headers.set("x-request-id", requestId);
    return response;
  }
  // Stock sections need the owner or an Active plan (Plus or trial, canSeeStockData) whatever EODHD_PRIVATE_USE and
  // VENDOR_DISPLAY_LICENSE say; only the fixture sample universe with private use off is open. Fund sections need the owner,
  // Active or Passive. owner-allocation stays owner-only. The dashboard gates its own vendor content, so it is not refused here.
  // ETF data tabs and insiders (while markets are enabled) share the market gate.
  const area = areaOfPath(request.nextUrl.pathname);
  const access = areaAccess(area);
  const market = marketArea(area);
  // Legal and feature gates that hold a page back for every viewer: they win over the vendor gate, so a closed page is a 404, never
  // a sign-in.
  const legallyClosed = access === "closed";
  if (stockRoutesGated() && privateDataRoute && !pageGatedSections.has(section) && !legallyClosed) {
    const who = await viewer();
    const asViewer = await pageViewer();
    const allowed = section === "owner-allocation" ? who?.owner === true : fundDataSections.has(section) ? canOpenFunds(asViewer) : canSeeStockData(asViewer);
    if (!allowed && who && access === "owner" && documentRequest(request.headers)) return withPrivate(statusPage("notFound", 404, locale === "sk" ? "sk" : "en", requestId));
    if (!allowed) return denied(request, locale, section, Boolean(who));
  }
  if (market && featureFlags.MARKETS_VIEWS && !marketsViewable(await pageViewer(), process.env, isEtfDataPath(request.nextUrl.pathname) ? "etf" : marketSection(section))) {
    return denied(request, locale, section, Boolean(await viewer()));
  }
  if (section === "etf" && !legallyClosed) {
    const asViewer = await pageViewer();
    const open = access === "owner" ? isOwner(asViewer) && !asViewer.preview : canOpenFunds(asViewer);
    if (!open) return withPrivate(statusPage("notFound", 404, locale === "sk" ? "sk" : "en", requestId));
  }
  if (section === "account" && featureFlags.AUTH && !ticker && !(await viewer())) {
    const response = await denied(request, locale, section, false);
    response.headers.set("Vary", "Cookie");
    return response;
  }
  // Owner pages: anonymous browsers go to sign-in, a signed-in non-owner gets the 404 page, other clients a plain 401.
  const ownerOnly = (section === "owner" && featureFlags.OWNER_VIEW) || (section === "sizing" && featureFlags.ADVICE_OUTPUT);
  if (ownerOnly && !(await ownerRequest())) {
    const signedIn = Boolean(await viewer());
    if (signedIn) return withPrivate(statusPage("notFound", 404, locale === "sk" ? "sk" : "en", requestId));
    if (documentRequest(request.headers)) {
      const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
      return new NextResponse(null, { status: 303, headers: {
        Location: sameOrigin(request, `/${locale}/sign-in?mode=sign-in&next=${encodeURIComponent(next)}`),
        "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex",
      } });
    }
    return new NextResponse(null, { status: 401, headers: privateHeaders });
  }
  // Legal and owner gates come first and never read the viewer: admin does not bypass them. PAYWALL no longer hides /scanner.
  const unavailable = legallyClosed
    || (section === "plus-preview" && areaAccess(request.nextUrl.searchParams.get("page") ?? "") === "closed")
    || (section === "design" && !designViewEnabled())
    || (section === "account" && (!featureFlags.AUTH || (ticker === "magic-link" && !featureFlags.MAGIC_LINK)))
    || (section === "waitlist" && (!featureFlags.WAITLIST || !waitlistStore()))
    || (section === "etf" && !(await etfPageExists(area, request.nextUrl.searchParams)))
    || (section === "company" && (!ticker || !(await instrumentForTicker(ticker))));
  if (!unavailable) {
    const response = NextResponse.next({ request: { headers: incoming } });
    const perViewer = customerCookie || section === "account" || ownerOnly || market || privateDataRoute;
    if (perViewer) {
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("Vary", "Cookie");
    }
    if (perViewer || (documentRequest(request.headers) && section !== "opengraph-image")) {
      response.headers.set("x-request-id", requestId);
      response.headers.set("server-timing", `rid;desc="${requestId}"`);
    }
    const indexedSample = !stockRoutesGated() && sampleIndexedSections.has(section);
    if (section === "account" || ownerOnly || market || (privateDataRoute && !indexedSample)) response.headers.set("X-Robots-Tag", "noindex");
    if (request.nextUrl.searchParams.has("view")) response.headers.set("X-Robots-Tag", "noindex");
    return response;
  }
  const response = statusPage("notFound", 404, locale === "sk" ? "sk" : "en", requestId);
  writeHttpLog({ route: section === "company" ? "/company/[ticker]" : `/${section}`, locale, status: 404, durationMs: Math.round(performance.now() - start), requestId, message: "Page not found" }, true);
  return response;
}

const withPrivate = (response: Response) => {
  for (const [key, value] of Object.entries(privateHeaders)) response.headers.set(key, value);
  return response;
};

// Every path except Next's static assets, so the CSP also reaches unknown paths. `handle` keeps the old scope for everything else.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.svg|fonts/).*)"] };
