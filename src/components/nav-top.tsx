import { IntentLink } from "@/components/kit/intent-link";
import { getMessages, localeCookie, otherLocale, type Locale } from "@/i18n";
import { getLaunchMessages } from "@/i18n/launch-messages";
import { getIdentityMessages } from "@/i18n/identity-messages";
import { getKitMessages } from "@/i18n/kit-messages";
import { getSearchMessages } from "@/i18n/search-messages";
import { BrandMark } from "./nav";
import { LanguageSwitch, MenuToggle, VisitorSignIn } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";
import { TopBarIdentity } from "./auth/identity";
import { SearchBox } from "./search/search-box";
import styles from "./nav-top.module.css";

/**
 * Presentation shell header for Welcome, pricing, sign-in, reset, methodology and legal pages. No sidebar and no links into gated app
 * pages, so nothing here prefetches a private route. It reads no feature flag, so the static HTML does not depend on the build env. The
 * signed-in state comes from the identity island.
 */
export function TopBar({ locale }: { locale: Locale }) {
  const m = getMessages(locale);
  const t = getIdentityMessages(locale);
  const shell = getKitMessages(locale).shell;
  const pricing = getLaunchMessages(locale).pricing.title;
  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <IntentLink className={`brand ${styles.brand}`} href={`/${locale}`} aria-label={m.nav.home}>
          <BrandMark />
          <span className={`brand-name ${styles.brandName}`}>InvestBuddy</span>
        </IntentLink>
        <div className={styles.primary}>
          <TopBarIdentity locale={locale} />
        </div>
        <MenuToggle openLabel={shell.openMenu} closeLabel={shell.closeMenu} controls="top-panel" />
        <div className={styles.panel} id="top-panel">
          <nav aria-label={t.siteNav} className={styles.links}>
            <IntentLink href={`/${locale}/methodology`}>{m.nav.methodology}</IntentLink>
            <IntentLink href={`/${locale}/pricing`}>{pricing}</IntentLink>
            <VisitorSignIn locale={locale} label={t.signIn} className={styles.menuOnly} />
          </nav>
          <div className={styles.tools}>
            <SearchBox locale={locale} labels={getSearchMessages(locale)} placement="bar" items={[
              { href: "/dashboard", text: m.nav.dashboard },
              { href: "/methodology", text: m.nav.methodology },
              { href: "/pricing", text: pricing },
            ]} />
            <LanguageSwitch locale={locale} target={otherLocale(locale)} name={m.language.otherName} action={m.language.otherAction} cookie={localeCookie} />
            <ThemeToggle toDark={m.theme.toDark} toLight={m.theme.toLight} generic={m.theme.generic} />
          </div>
        </div>
      </div>
    </header>
  );
}
