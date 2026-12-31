import { messages, type Messages, type Plural } from "./messages";
import { formatNumber } from "./format";
import { defaultLocale, isLocale, localeCookie, locales, type Locale } from "./status-messages";

export type { Locale, Messages, Plural };
export { defaultLocale, isLocale, localeCookie, locales };

/** BCP 47 tags used for Intl formatting and hreflang. */
export { intlTag } from "./format";

/** Operator disclosure text comes from OPERATOR_DISCLOSURE_EN / OPERATOR_DISCLOSURE_SK; unset or blank keeps the banner hidden. */
export function getMessages(locale: Locale): Messages {
  const base = messages[locale];
  const disclosure = process.env[`OPERATOR_DISCLOSURE_${locale.toUpperCase()}`]?.trim();
  return disclosure ? { ...base, common: { ...base.common, operatorDisclosure: disclosure } } : base;
}

export { otherLocale } from "./format";

/** Replace `{name}` placeholders. Unknown placeholders are left in place so tests catch them. */
export { fill } from "./format";

export { formatCompact, formatNumber, formatPercent, formatScorePercent, plural } from "./format";

export function formatPrice(locale: Locale, value: number | null): string {
  return value === null ? getMessages(locale).ruleDetails.unknown : formatNumber(locale, value, 2);
}

/** Dates in the engine are ISO `YYYY-MM-DD` session dates; format them in UTC so server and client agree. */
export { formatDate } from "./format";

/** Path for the same page in another locale. `path` is the part after the locale, starting with `/` or empty. */
export { localePath } from "./format";

/** Pick the best supported locale from an Accept-Language header. Czech readers get Slovak. */
export { negotiateLocale } from "./format";
