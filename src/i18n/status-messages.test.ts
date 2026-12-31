import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultLocale, isLocale, localeCookie, locales } from "./index";
import { messages } from "./messages";
import * as status from "./status-messages";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const leaves = (value: unknown, path = ""): [string, unknown][] =>
  value && typeof value === "object" ? Object.entries(value).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key)) : [[path, value]];

describe("status messages", () => {
  it("has the same non-empty keys in EN and SK", () => {
    const en = leaves(status.statusMessages.en);
    const sk = leaves(status.statusMessages.sk);
    expect(sk.map(([key]) => key)).toEqual(en.map(([key]) => key));
    for (const [key, text] of [...en, ...sk]) expect(typeof text === "string" && text.trim().length > 0, key).toBe(true);
  });

  it.each(locales)("feeds the %s dictionary from the same copy", (locale) => {
    expect(messages[locale].errors).toBe(status.statusMessages[locale].errors);
    expect(messages[locale].common.loading).toBe(status.statusMessages[locale].loading);
    expect(status.getStatusMessages(locale)).toBe(status.statusMessages[locale]);
  });

  it("shares the locale helpers with the main i18n entry", () => {
    expect(locales).toBe(status.locales);
    expect(defaultLocale).toBe(status.defaultLocale);
    expect(localeCookie).toBe(status.localeCookie);
    expect(isLocale).toBe(status.isLocale);
    expect(status.isLocale("sk")).toBe(true);
    expect(status.isLocale("cs")).toBe(false);
  });

  it("stays a standalone module, so status screens ship no rule or page copy", () => {
    expect(read("./status-messages.ts")).not.toMatch(/^\s*import\s/m);
    for (const screen of ["../app/[locale]/page-loading.tsx", "../app/[locale]/error.tsx", "../app/[locale]/not-found.tsx", "../app/global-error.tsx"]) {
      const source = read(screen);
      expect(source, screen).toContain('from "@/i18n/status-messages"');
      expect(source, screen).not.toMatch(/from "@\/i18n"|from "@\/i18n\/messages"/);
    }
  });
});
