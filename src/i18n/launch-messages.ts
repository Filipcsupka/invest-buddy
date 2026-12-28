import type { Locale } from "./index";

/**
 * Copy for the waitlist launch pages: landing section and pricing page. The signup form uses `waitlist` in messages.ts. Kept apart from messages.ts so the two do not collide while
 * several branches edit copy. Slovak text needs the native review in W23.
 */
const en = {
  landing: {
    ctaWaitlist: "Join the waitlist",
  },
  pricing: {
    title: "Pricing",
    waitlistTitle: "Get one email when InvestBuddy opens",
  },
};

export type LaunchMessages = typeof en;

const sk: LaunchMessages = {
  landing: {
    ctaWaitlist: "Zapísať sa na čakací zoznam",
  },
  pricing: {
    title: "Cenník",
    waitlistTitle: "Jeden e-mail, keď InvestBuddy spustíme",
  },
};

const catalog: Record<Locale, LaunchMessages> = { en, sk };

export function getLaunchMessages(locale: Locale): LaunchMessages {
  return catalog[locale];
}
