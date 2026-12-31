import { afterEach, expect, it } from "vitest";
import robots from "./robots";
import { siteUrl } from "@/i18n/metadata";

const original = { noindex: process.env.SITE_NOINDEX, privateUse: process.env.EODHD_PRIVATE_USE, mode: process.env.DATA_MODE };
afterEach(() => {
  if (original.noindex === undefined) delete process.env.SITE_NOINDEX; else process.env.SITE_NOINDEX = original.noindex;
  if (original.privateUse === undefined) delete process.env.EODHD_PRIVATE_USE; else process.env.EODHD_PRIVATE_USE = original.privateUse;
  if (original.mode === undefined) delete process.env.DATA_MODE; else process.env.DATA_MODE = original.mode;
});

it("allows public pages, closes the API and owner page, and names the sitemap", async () => {
  delete process.env.SITE_NOINDEX;
  process.env.EODHD_PRIVATE_USE = "off";
  process.env.DATA_MODE = "fixture";
  expect(await robots()).toEqual({ rules: { userAgent: "*", allow: "/", disallow: ["/api/", ...["en", "sk"].flatMap((locale) => [...["owner-allocation", "indices", "economy", "calendar", "congress", "news", "screener"].map((route) => `/${locale}/${route}`), `/${locale}/owner/`])] }, sitemap: `${siteUrl}/sitemap.xml` });
});

it("keeps private vendor routes out of crawlers when private use is on", async () => {
  process.env.EODHD_PRIVATE_USE = "on";
  const rules = (await robots()).rules as { disallow: string[] };
  for (const path of ["/en/dashboard", "/en/scanner", "/en/company", "/sk/etf", "/sk/track-record"]) expect(rules.disallow).toContain(path);
});

it("keeps stored stock routes out of crawlers in DB mode with private use off", async () => {
  delete process.env.SITE_NOINDEX;
  process.env.EODHD_PRIVATE_USE = "off";
  process.env.DATA_MODE = "db";
  const rules = (await robots()).rules as { disallow: string[] };
  for (const path of ["/en/dashboard", "/en/stocks", "/en/company", "/sk/heatmap", "/sk/track-record", "/sk/insiders"]) expect(rules.disallow).toContain(path);
});

it("blocks the whole site on staging", async () => {
  process.env.SITE_NOINDEX = "1";
  expect(await robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
});
