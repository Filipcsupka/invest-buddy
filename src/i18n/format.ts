import type { Plural } from "./messages";
import { defaultLocale, type Locale } from "./status-messages";

export const intlTag: Record<Locale, string> = { en: "en-GB", sk: "sk-SK" };

export function otherLocale(locale: Locale): Locale {
  return locale === "en" ? "sk" : "en";
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

const FORMATTER_LIMIT = 64;
const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();
const pluralRules = new Map<Locale, Intl.PluralRules>();

function reuse<T>(cache: Map<string, T>, key: string, create: () => T): T {
  const cached = cache.get(key);
  if (cached) return cached;
  if (cache.size >= FORMATTER_LIMIT) cache.clear();
  const created = create();
  cache.set(key, created);
  return created;
}

function numberFormat(locale: Locale, key: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  return reuse(numberFormats, `${locale}:${key}`, () => new Intl.NumberFormat(intlTag[locale], options));
}

function dateFormat(locale: Locale, key: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return reuse(dateFormats, `${locale}:${key}`, () => new Intl.DateTimeFormat(intlTag[locale], options));
}

export function plural(locale: Locale, forms: Plural, n: number): string {
  let rules = pluralRules.get(locale);
  if (!rules) { rules = new Intl.PluralRules(intlTag[locale]); pluralRules.set(locale, rules); }
  const rule = rules.select(n);
  const form = rule === "one" || rule === "few" || rule === "many" ? forms[rule] : forms.other;
  return fill(form, { n: formatNumber(locale, n) });
}

export function formatNumber(locale: Locale, value: number, digits = 0): string {
  return numberFormat(locale, `decimal:${digits}`, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

export function formatPercent(locale: Locale, ratio: number, digits = 1): string {
  return numberFormat(locale, `percent:${digits}`, { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(ratio);
}

export function formatScorePercent(locale: Locale, percent: number): string {
  return formatPercent(locale, percent / 100, Number.isInteger(percent) ? 0 : 1);
}

export function formatCompact(locale: Locale, value: number): string {
  return numberFormat(locale, "compact", { notation: "compact", maximumFractionDigits: 2 }).format(value);
}

export function formatDate(locale: Locale, iso: string, style: "medium" | "short" = "medium"): string {
  if (!iso) return "";
  const date = new Date(`${iso}T00:00:00Z`);
  if (style === "short") return dateFormat(locale, "short", { day: "numeric", month: "short", timeZone: "UTC" }).format(date);
  return dateFormat(locale, "medium", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

export function localePath(locale: Locale, path = ""): string {
  return `/${locale}${path}`;
}

export function negotiateLocale(header: string | null | undefined): Locale {
  if (!header) return defaultLocale;
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return { tag: tag.toLowerCase(), q: q ? Number(q.slice(2)) : 1 };
    })
    .filter(({ tag, q }) => tag && Number.isFinite(q) && q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of ranked) {
    const base = tag.split("-")[0];
    if (base === "sk" || base === "cs") return "sk";
    if (base === "en") return "en";
  }
  return defaultLocale;
}
