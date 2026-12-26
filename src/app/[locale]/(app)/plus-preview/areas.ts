import { getMessages, type Locale } from "@/i18n";
import { getHeatmapMessages } from "@/i18n/heatmap-messages";
import { getIdentityMessages } from "@/i18n/identity-messages";
import { getEtfMessages } from "@/i18n/etf-messages";
import { areaAccess, areaOfPath, type LockedAreaAccess } from "@/viewer/area-access";

type AreaKey = keyof ReturnType<typeof getIdentityMessages>["plusPage"]["areas"];
type AreaPlan = LockedAreaAccess;
export type LockedArea = { key: AreaKey; name: string; description: string; plan: AreaPlan };
export type AskedArea = { key: AreaKey | "etf/research"; name: string; plan: AreaPlan };

const navKeys = {
  dashboard: "dashboard", company: "stockScreen", stocks: "stockScreen", scanner: "stockScreen", ideas: "ideas", "track-record": "trackRecord", insiders: "insiders", portfolio: "portfolio",
  "etf/track-record": "etfTrackRecord", congress: "congress", news: "news", screener: "marketLists", sizing: "sizing",
} as const;
const openSections = new Set<string>(["dashboard", "portfolio"]);

export function lockedArea(locale: Locale, page: string | null | undefined): LockedArea | null {
  const areas = getIdentityMessages(locale).plusPage.areas;
  if (!page || !Object.prototype.hasOwnProperty.call(areas, page)) return null;
  const key = page as AreaKey;
  const plan = areaAccess(key);
  if (plan === "closed" || plan === "free") return null;
  const name = key === "heatmap" ? getHeatmapMessages(locale).navLabel : getMessages(locale).nav[navKeys[key]];
  return { key, name, description: areas[key], plan };
}

export function lockedAreaForPath(locale: Locale, path: string): AskedArea | null {
  const url = new URL(path, "http://localhost");
  const route = areaOfPath(url.pathname);
  const [section] = route.split("/");
  if (!section || openSections.has(section)) return null;
  if (section === "plus-preview" || section === "opens-soon") return lockedArea(locale, url.searchParams.get("page"));
  const plan = areaAccess(route);
  if (plan === "closed" || plan === "free") return null;
  if (section === "etf" && plan === "owner" && route !== "etf/track-record") return { key: "etf/research", name: getEtfMessages(locale).ownerPicksTitle, plan };
  return lockedArea(locale, route === "etf/track-record" ? route : section);
}
