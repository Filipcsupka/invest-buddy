import type { Metadata } from "next";
import { WelcomeHero } from "@/components/welcome/sections";
import { Story } from "@/components/welcome/story";
import styles from "@/components/welcome/welcome.module.css";
import { pageMetadata } from "@/i18n/metadata";
import { getWelcomeMessages } from "@/i18n/welcome-messages";
import { resolveLocale, type LocaleParams } from "@/app/[locale]/locale";

/*
 * The Welcome page. One HTML per locale for every visitor: no headers(), no cookies, no database and no vendor read here. Every score on
 * the page is SAMPLE data from invented companies, scored by the real engine (src/components/welcome/sample-data.ts). Signed-in state
 * arrives through small client islands (SignedInSwap, AccountEntry) and the motion layer loads after the page is idle.
 */

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = getWelcomeMessages(locale).hero;
  return pageMetadata(locale, "", null, `${t.title} ${t.lede}`);
}

export default async function Welcome({ params }: LocaleParams) {
  "use cache";
  const locale = await resolveLocale(params);
  return (
    <div className={styles.page} data-welcome="">
      <WelcomeHero locale={locale} />
      <Story locale={locale} />
    </div>
  );
}
