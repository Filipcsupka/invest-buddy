import { marketsViewable } from "@/markets/gate";
import { canOpenFunds, canSeeStockData, type Viewer } from "@/viewer/viewer";

/**
 * What each plan opens, read from the real gates rather than written by hand, so /pricing cannot drift from the route rules.
 */
export type PlanAccess = "yes" | "no";
export type PricedPlan = "free" | "plus";
export type AccessArea = "method" | "macro" | "markets" | "funds" | "stocks";

const PLAN_VIEWERS: Record<PricedPlan, Viewer> = {
  free: { tier: "free", preview: false, userId: "plan-free", plan: "free" },
  plus: { tier: "paid", preview: false, userId: "plan-plus", plan: "plus" },
};
const PRODUCTION = { EODHD_PRIVATE_USE: "on", DATA_MODE: "db", MARKETS_VIEWS: "on" };

const GATES: Record<AccessArea, (viewer: Viewer, env: Record<string, string>) => boolean> = {
  method: () => true,
  macro: () => true,
  markets: (viewer, env) => marketsViewable(viewer, env, "indices"),
  funds: canOpenFunds,
  stocks: (viewer, env) => canSeeStockData(viewer, env),
};

export const ACCESS_AREAS: readonly AccessArea[] = ["method", "macro", "markets", "funds", "stocks"];
export const PRICED_PLANS: readonly PricedPlan[] = ["free", "plus"];

export function planAccess(area: AccessArea, plan: PricedPlan): PlanAccess {
  return GATES[area](PLAN_VIEWERS[plan], PRODUCTION) ? "yes" : "no";
}
