import type { MetadataRoute } from "next";
import { requestStarted } from "@/app/request-time";
import { siteNoindex, siteUrl } from "@/i18n/metadata";
import { stockRoutesGated } from "@/viewer/viewer";
import { PRIVATE_DATA_SECTIONS } from "./private-data-routes";

/** Public pages are open; `/api/` and the owner page are not for crawlers. Staging (SITE_NOINDEX) blocks everything. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  await requestStarted();
  if (siteNoindex()) return { rules: { userAgent: "*", disallow: "/" } };
  const privateRoutes = stockRoutesGated() ? PRIVATE_DATA_SECTIONS : [];
  const routes = [...new Set([...privateRoutes, "owner-allocation", "indices", "economy", "calendar", "congress", "news", "screener"])];
  const disallow = ["/api/", ...["en", "sk"].flatMap((locale) => [...routes.map((route) => `/${locale}/${route}`), `/${locale}/owner/`])];
  return { rules: { userAgent: "*", allow: "/", disallow }, sitemap: `${siteUrl}/sitemap.xml` };
}
