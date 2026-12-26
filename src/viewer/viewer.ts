import { flags, type Flags } from "@/config/flags";
import { TIER_LIMITS, tierEntry, type LimitKey, type TierId } from "@/config/tiers";
import type { Plan } from "@/entitlements/plan";

export type Tier = "free" | "paid" | "admin";
/**
 * `owner` is true only for a session whose user id is listed in OWNER_USER_IDS (see `isOwnerUser`).
 * `userId`, `plan` and `planEndsAt` are set for a signed-in customer.
 */
export type Viewer = { tier: Tier; preview: boolean; owner?: boolean; userId?: string | null; plan?: Plan; planEndsAt?: Date | null };

/** `overview` is a free account or a visitor. The owner is outside the paths and sees everything. */
export type InvestorPath = "active" | "overview";

/** Request header the proxy sets for `?view=free`. */
export const PREVIEW_HEADER = "x-tier-preview";

/**
 * Non-owner fallback. PAYWALL off keeps the soft launch open without granting owner access.
 */
export function baseViewer(f: Pick<Flags, "AUTH" | "PAYWALL"> = flags()): Viewer {
  return { tier: f.PAYWALL ? "free" : "paid", preview: false };
}

/** The one owner check. Owner viewers come only from `viewerFromHeaders`, never from a cookie hint. */
export function isOwner(viewer: Pick<Viewer, "owner">): boolean {
  return viewer.owner === true;
}

/** `?view=free` turns an admin request into a free render. It is ignored for every other viewer. */
export function resolveViewer(f: Pick<Flags, "AUTH" | "PAYWALL"> = flags(), view?: string | null, owner = false): Viewer {
  if (owner) return view === "free" ? { tier: "free", preview: true, owner: true, userId: null } : { tier: "admin", preview: false, owner: true, userId: null };
  return baseViewer(f);
}

/** False only for a free viewer on a paid lock segment. Depth-limited segments stay visible; use limitFor for the depth. */
export function canSee(viewer: Viewer, id: TierId): boolean {
  const entry = tierEntry(id);
  if (entry.tier === "free" || viewer.tier !== "free") return true;
  return entry.mode !== "lock";
}

/** The depth limit for this viewer, or null for no limit. Admin and paid use the paid column. */
export function limitFor(viewer: Viewer, key: LimitKey): number | null {
  return TIER_LIMITS[viewer.tier === "free" ? "free" : "paid"][key];
}

/** Null when the viewer may use the feature, otherwise a private 401 (signed out) or 403 (signed in, upgrade needed). */
export function requireFeature(viewer: Viewer, id: TierId): Response | null {
  if (canSee(viewer, id)) return null;
  return Response.json({ error: viewer.userId ? "Upgrade required" : "Sign in required" }, {
    status: viewer.userId ? 403 : 401,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}

/** A signed-in customer with an active Plus entitlement, paid or trial. */
export function hasActivePlan(viewer: Pick<Viewer, "userId" | "plan">): boolean {
  return Boolean(viewer.userId && (viewer.plan === "plus" || viewer.plan === "trial"));
}

/** The path this viewer's plan opens, or null for the owner (who sees every path). */
export function investorPath(viewer: Viewer): InvestorPath | null {
  if (isOwner(viewer) && !viewer.preview) return null;
  if (viewer.preview) return "overview";
  if (hasActivePlan(viewer)) return "active";
  return "overview";
}

/**
 * Stock score data (scores, prices, EPS, the shortlist, portfolio and track-record score parts) for this viewer: the owner and a
 * customer with an active Plus entitlement (paid or trial, not the PAYWALL-off soft tier). Product rule of 2026-11-13: this is the
 * Active path, whatever EODHD_PRIVATE_USE and VENDOR_DISPLAY_LICENSE say. Free accounts and visitors never get it.
 * `env` is kept for call-site compatibility; no flag widens this permission.
 */
export function canUseVendorData(viewer: Viewer, _env: Record<string, string | undefined> = process.env): boolean {
  void _env;
  return isOwner(viewer) || hasActivePlan(viewer);
}

/**
 * Stock routes are gated whenever they can show stored data: always outside fixture mode. Fixture mode with private use off has only
 * the checked-in sample universe (no vendor data), which stays open to every visitor for local runs and the e2e suite.
 */
export function stockRoutesGated(env: Record<string, string | undefined> = process.env): boolean {
  return env.EODHD_PRIVATE_USE === "on" || env.DATA_MODE !== "fixture";
}

/**
 * May this viewer see stock data on the dashboard and the stock routes (stocks, scanner, shortlist, company, heatmap, portfolio,
 * track record, insiders)? Stored stock data is the owner or an Active plan (Plus or trial) only, whatever EODHD_PRIVATE_USE and
 * VENDOR_DISPLAY_LICENSE say. Only the fixture sample universe (stockRoutesGated false) is open. The owner's free preview counts as
 * a visitor.
 */
export function canSeeStockData(viewer: Viewer, env: Record<string, string | undefined> = process.env): boolean {
  if (!stockRoutesGated(env)) return true;
  return !viewer.preview && canUseVendorData(viewer);
}

/** ETF ratings, the ETF catalog and fund pages. */
export function canOpenFunds(viewer: Viewer): boolean {
  return canUseFundData(viewer);
}

/** Vendor-derived fund and market data (ETF ratings, fund pages, indices, economy, calendar). It never opens stock routes: those use canSeeStockData. */
export function canUseFundData(_viewer: Viewer): boolean {
  void _viewer;
  return true;
}
