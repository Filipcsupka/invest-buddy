import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (file: string) => readFileSync(file, "utf8");
const calls = read("src/app/fonts.ts").split("localFont({").slice(1).map((call) => call.slice(0, call.indexOf("});")));

it("loads the four self-hosted subsets through next/font/local and keeps their unicode ranges", () => {
  expect(calls).toHaveLength(4);
  for (const call of calls) {
    const file = /src: "\.\.\/\.\.\/public\/fonts\/([a-z-]+\.woff2)"/.exec(call)?.[1];
    expect(file && existsSync(`public/fonts/${file}`), call).toBe(true);
    expect(call).toMatch(/declarations: \[\{ prop: "unicode-range", value: "U\+[0-9A-F]{4}/);
    expect(call).toContain('display: "swap"');
  }
});

it("gives the Latin subsets fallback metrics and preloads no subset", () => {
  const latin = calls.filter((call) => !call.includes("-latin-ext-"));
  const extended = calls.filter((call) => call.includes("-latin-ext-"));
  expect(latin).toHaveLength(2);
  expect(extended).toHaveLength(2);
  for (const call of calls) expect(call).toContain("preload: false");
  for (const call of latin) {
    expect(call).toContain('adjustFontFallback: "Arial"');
    expect(call).toContain('value: "U+0000-00FF');
  }
  for (const call of extended) {
    expect(call).toContain("adjustFontFallback: false");
    expect(call).toContain('value: "U+0100-02BA');
  }
});

it("puts the Latin Extended family first so Slovak letters never fall through to the fallback face", () => {
  const sheet = read("src/app/fonts.css");
  expect(sheet).not.toContain("@font-face");
  expect(sheet).toContain("--font-sans: var(--font-inter-latin-ext), var(--font-inter-latin);");
  expect(sheet).toContain("--font-display: var(--font-manrope-latin-ext), var(--font-manrope-latin);");
  expect(read("src/app/[locale]/layout.tsx")).toContain("<html lang={locale} className={fontVariables} suppressHydrationWarning>");
  expect(read("src/app/[locale]/(marketing)/page.tsx")).not.toMatch(/preload\(|\/fonts\//);
});
