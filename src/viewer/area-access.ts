import { isEtfDataPath } from "@/components/etf/tabs";
import { flags } from "@/config/flags";
import { vendorLicensed } from "./viewer";

export type AreaAccess = "free" | "passive" | "plus" | "owner" | "closed";
export type OpenAreaAccess = Exclude<AreaAccess, "closed">;

const ownerSections = new Set(["sizing", "owner", "owner-allocation"]);
const fundSections = new Set(["etf", "indices", "economy", "calendar"]);
const licensedFreeSections = new Set(["indices", "economy", "calendar"]);
const marketSections = new Set(["indices", "economy", "calendar", "congress", "news", "screener"]);

export const areaOfPath = (pathname: string) => pathname.split("/").slice(2).filter(Boolean).join("/");

export function marketArea(area: string, env: Record<string, string | undefined> = process.env): boolean {
  const [section] = area.split("/");
  return marketSections.has(section) || (section === "insiders" && flags(env).MARKETS_VIEWS) || isEtfDataPath(`/en/${area}`);
}

function areaClosed(area: string, env: Record<string, string | undefined>): boolean {
  const [section] = area.split("/");
  const f = flags(env);
  return (marketArea(area, env) && !f.MARKETS_VIEWS)
    || (section === "insiders" && !f.INSIDERS_PAGE)
    || (section === "sizing" && !f.ADVICE_OUTPUT)
    || (section === "ideas" && (!f.IDEAS_PAGE || !f.ADVICE_OUTPUT))
    || ((section === "owner" || section === "owner-allocation") && !f.OWNER_VIEW);
}

export function areaAccess(area: string, env: Record<string, string | undefined> = process.env): AreaAccess {
  if (areaClosed(area, env)) return "closed";
  const [section, page, key] = area.split("/");
  if (ownerSections.has(section) || (section === "etf" && Boolean(page) && !(page === "fund" && key))) return "owner";
  if (licensedFreeSections.has(section) && vendorLicensed(env)) return "free";
  return fundSections.has(section) ? "passive" : "plus";
}
