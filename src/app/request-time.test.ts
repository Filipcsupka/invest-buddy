import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]));
const sources = files("src/app").filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
const read = (file: string) => readFileSync(file, "utf8");
const pages = sources.filter((file) => file.endsWith("/page.tsx"));
const staticPages = ["src/app/[locale]/(marketing)/page.tsx", "src/app/[locale]/(marketing)/pricing/page.tsx", "src/app/[locale]/(marketing)/reset/page.tsx"];
const waitsForRequest = (source: string) => /export default withPageLog\(/.test(source) || /export default async function \w+\([^\n]*\{\n {2}await requestStarted\(\);\n/.test(source);

it("exports no route segment config that Cache Components rejects", () => {
  for (const file of sources) expect(read(file), file).not.toMatch(/^export const (dynamic|revalidate|dynamicParams|runtime|fetchCache)\b/m);
});

it("renders every page at request time, apart from the three pages that read no env and no data", () => {
  expect(pages.length).toBeGreaterThan(30);
  for (const file of pages) expect(waitsForRequest(read(file)), file).toBe(!staticPages.includes(file));
  for (const file of staticPages) expect(read(file), file).not.toMatch(/next\/headers|next\/server|@\/data\/|@\/db\/|@\/viewer\/|flags\(|process\.env|searchParams/);
});

it("waits for the request before the page log reads the clock or the headers", () => {
  const source = read("src/app/page-log.ts");
  expect(source.indexOf("await requestStarted();")).toBeGreaterThan(-1);
  expect(source.indexOf("await requestStarted();")).toBeLessThan(source.indexOf("performance.now()"));
  expect(source.indexOf("await requestStarted();")).toBeLessThan(source.indexOf("randomUUID()"));
});

it("keeps every env-dependent part of the shared shells in a request-time hole", () => {
  const root = read("src/app/[locale]/layout.tsx");
  expect(root).toMatch(/<RequestTime render=\{\(\) => <><JsonLd data=\{siteJsonLd\(locale\)\} \/><Analytics \/><\/>\} \/>/);
  expect(root).toMatch(/if \(!isLocale\(locale\)\) return \{\};\n {2}await requestStarted\(\);/);
  expect(root).not.toMatch(/flags\(|process\.env/);
  const app = read("src/app/[locale]/(app)/layout.tsx");
  expect(app).toMatch(/<RequestTime fallback=\{[^\n]+\} render=\{\(\) => <Nav locale=\{locale\} \/>\} \/>/);
  expect(app).toMatch(/<RequestTime render=\{\(\) => <Footer locale=\{locale\} \/>\} \/>/);
  expect(app).not.toMatch(/flags\(|process\.env/);
  const marketing = read("src/app/[locale]/(marketing)/layout.tsx");
  expect(marketing).toContain("<Footer locale={locale} data={false} />");
  expect(marketing).not.toMatch(/flags\(|process\.env/);
  for (const file of ["src/app/robots.ts", "src/app/sitemap.ts"]) expect(read(file), file).toMatch(/\{\n {2}await requestStarted\(\);\n/);
});

it("puts a loading boundary above every request-time page and none above the pages kept in the shell", () => {
  const boundaryAbove = (file: string) => {
    for (let dir = dirname(file); dir.startsWith("src/app/[locale]/("); dir = dirname(dir)) if (existsSync(join(dir, "loading.tsx"))) return true;
    return false;
  };
  const grouped = pages.filter((file) => file.startsWith("src/app/[locale]/("));
  expect(grouped.length).toBeGreaterThan(30);
  for (const file of grouped) expect(boundaryAbove(file), file).toBe(!staticPages.includes(file));
  expect(read("src/app/[locale]/page-loading.tsx")).not.toMatch(/useParams|usePathname|useSearchParams/);
});

it("caches the three shell pages with the default cache life in place of a revalidate export", () => {
  for (const file of staticPages) expect(read(file), file).toMatch(/export default async function \w+\(\{ params \}: LocaleParams\) \{\n {2}"use cache";\n/);
  expect(read("next.config.ts")).toContain("cacheLife: { default: { stale: 300, revalidate: 3600, expire: 86400 } }");
});

it("lets a direct call outside a request resolve at once", async () => {
  const { requestStarted } = await import("./request-time");
  await expect(requestStarted()).resolves.toBeUndefined();
});
