import { cache } from "react";
import { marketsViewable } from "@/markets/gate";
import { canOpenFunds, getViewer } from "@/viewer/get-viewer";
import { isOwner } from "@/viewer/viewer";
import { notFound } from "next/navigation";

/** Non-throwing access check for stored ETF fund data (the ETF section of the market gate). */
export async function etfOwnerView(): Promise<boolean> {
  try { return marketsViewable(await getViewer(), process.env, "etf"); } catch { return false; }
}

/** Weekly pick records are private to the owner. The one owner check for ETF research. */
export async function etfPickOwnerView(): Promise<boolean> {
  try { const viewer = await getViewer(); return isOwner(viewer) && !viewer.preview; } catch { return false; }
}

/** ETF scores and the catalog. Never a stock permission. */
export async function etfScoreView(): Promise<boolean> {
  try { return canOpenFunds(await getViewer()); } catch { return false; }
}

export const requireEtfScreeningAccess = cache(async (): Promise<void> => {
  if (!await etfScoreView()) notFound();
});

/**
 * The model research (pick cards with thesis, call, conviction and plan, and their track record) is the owner's private workflow
 * (ADR-001). Any other viewer, the owner's free preview included, gets a 404 before a pick is read.
 */
export const requireEtfResearchOwner = cache(async (): Promise<void> => {
  if (!await etfPickOwnerView()) notFound();
});
