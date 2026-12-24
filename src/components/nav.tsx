import Link from "next/link";
import { IntentLink } from "@/components/kit/intent-link";
import { getMessages, localeCookie, otherLocale, type Locale } from "@/i18n";
import { LanguageSwitch, MenuToggle, NavLinks, SideToggle } from "./nav-links";
import { IconArrowRight } from "./icons";
import { ThemeToggle } from "./theme-toggle";
import { flags } from "@/config/flags";
import { getLegalMessages } from "@/i18n/legal-messages";
import { getLaunchMessages } from "@/i18n/launch-messages";
import { getHeatmapMessages } from "@/i18n/heatmap-messages";
import { getNavSectionsMessages } from "@/i18n/nav-sections-messages";
import { getKitMessages } from "@/i18n/kit-messages";
import { IdentityChip, IdentityPanel } from "./auth/identity";
import { getIdentityMessages } from "@/i18n/identity-messages";
import { getSearchMessages } from "@/i18n/search-messages";
import { SearchBox } from "./search/search-box";
import { PRIVATE_DATA_SECTIONS } from "@/app/private-data-routes";
import { areaAccess } from "@/viewer/area-access";
import { stockRoutesGated } from "@/viewer/viewer";
import type { NavItem } from "./nav-links";

export function BrandMark() {
  return (
    <svg className="brand-mark" width="30" height="30" viewBox="0 0 30 30" aria-hidden="true" focusable="false">
      <rect className="brand-mark-tile" width="30" height="30" rx="8" />
      <rect className="brand-mark-bar" x="6.5" y="15" width="4.5" height="8.5" rx="1.5" />
      <rect className="brand-mark-bar" x="12.75" y="10.5" width="4.5" height="13" rx="1.5" />
      <rect className="brand-mark-signal" x="19" y="6" width="4.5" height="17.5" rx="1.5" />
    </svg>
  );
}

const privateSections = new Set<string>(PRIVATE_DATA_SECTIONS);

/**
 * The app shell sidebar. It reads no request data, so the shared HTML is the same for everyone. Entries a customer can really use are
 * rendered for all viewers; stock pages (whenever stockRoutesGated) render locked until /api/me confirms an Active plan or owner
 * session. A display licence never unlocks them.
 * Market and ETF links use the same Plus preview pattern. Server gates in the proxy stay the authority.
 * Docs: docs/app-panel-audit.md.
 */
export function Nav({ locale }: { locale: Locale }) {
  const m = getMessages(locale);
  const kit = getKitMessages(locale);
  const target = otherLocale(locale);
  const f = flags();
  const id = getIdentityMessages(locale);
  const lock = { open: id.open, free: id.plan.free, plus: id.plus, locked: id.locked, owner: m.nav.ownerOnly, passive: id.plan.passive, lockedPassive: id.lockedPassive };
  // Stock items lock whenever the proxy gates them (stockRoutesGated); a display licence never opens stock data.
  const vendorLocked = stockRoutesGated();
  const available = (item: NavItem) => areaAccess(item.href.slice(1)) !== "closed";
  const gated = (item: NavItem): NavItem => {
    const access = areaAccess(item.href.slice(1));
    return { ...item, locked: true, passive: access === "passive" || access === "free", freeOpen: access === "free" };
  };
  const vendor = (items: NavItem[]): NavItem[] => items.map((item) => {
    const locked = Boolean(item.locked || (vendorLocked && privateSections.has(item.href.slice(1).split("/")[0])));
    return { ...item, locked, tier: locked ? "plus" : item.tier ?? "free" };
  });
  const sections = getNavSectionsMessages(locale);
  const marketItems: NavItem[] = [
    { href: "/indices", text: m.nav.indices, icon: "indices" },
    { href: "/economy", text: m.nav.economy, icon: "economy" },
    { href: "/calendar", text: sections.calendar, icon: "economy" },
    { href: "/news", text: m.nav.news, icon: "news" },
    { href: "/congress", text: m.nav.congress, icon: "congress" },
    { href: "/insiders", text: m.nav.insiders, icon: "insiders" },
    { href: "/screener", text: m.nav.marketLists, icon: "scanner" },
  ].filter(available).map(gated);
  const etfItems: NavItem[] = [
    { href: "/etf", text: m.nav.etfRatings, icon: "scanner" },
  ].map(gated);
  const dashboardItem: NavItem = { href: "/dashboard", text: m.nav.dashboard, icon: "dashboard" };
  const stockItems = vendor([
    { href: "/stocks", text: m.nav.stockScreen, icon: "scanner" },
    { href: "/heatmap", text: getHeatmapMessages(locale).navLabel, icon: "heatmap" },
    { href: "/track-record", text: m.nav.trackRecord, icon: "track" },
    ...(!f.MARKETS_VIEWS ? [{ href: "/insiders", text: m.nav.insiders, icon: "insiders" }] : []),
    { href: "/ideas", text: m.nav.ideas, icon: "ideas", locked: true },
  ].filter(available));
  const learnItems: NavItem[] = [
    { href: "/methodology", text: m.nav.methodology, icon: "methodology", tier: "open" },
    { href: "/pricing", text: getLaunchMessages(locale).pricing.title, icon: "pricing", tier: "open" },
  ];
  return (
    <header className="site-header">
      <div className="side-top">
        <IntentLink className="brand" href={`/${locale}`} aria-label={m.nav.home}>
          <BrandMark />
          <span className="brand-name nav-text-wide">InvestBuddy</span>
        </IntentLink>
        <SideToggle collapseLabel={kit.shell.collapseSide} expandLabel={kit.shell.expandSide} />
        <IdentityChip locale={locale} auth={f.AUTH} />
        <MenuToggle openLabel={kit.shell.openMenu} closeLabel={kit.shell.closeMenu} />
      </div>
      <div className="side-panel" id="side-panel">
        <div className="side-scroll">
          <SearchBox locale={locale} labels={getSearchMessages(locale)} placement="side" items={[dashboardItem, ...stockItems, ...etfItems, ...(f.MARKETS_VIEWS ? marketItems : []), ...learnItems]} />
          {/* The dashboard is open to every viewer: it shows the investor paths and gates its own stock data. */}
          <NavLinks locale={locale} label={m.nav.dashboard} lock={lock} items={[dashboardItem]} />
          <NavLinks locale={locale} label={m.nav.learn} sectionLabel={m.nav.learn} lock={lock} audience="visitor" items={learnItems} />
          <NavLinks locale={locale} label={m.nav.stocks} sectionLabel={m.nav.stocks} lock={lock} area="stocks" items={stockItems} />
          {areaAccess("sizing") !== "closed" && <NavLinks locale={locale} label={m.nav.sizing} sectionLabel={m.nav.stocks} lock={lock} audience="owner" items={[{ href: "/sizing", text: m.nav.sizing, icon: "sizing" }]} />}
          <NavLinks locale={locale} label={m.nav.funds} sectionLabel={m.nav.funds} lock={lock} area="etf" items={etfItems.map((item) => ({ ...item, tier: "plus" }))} />
          {/* The ETF track record measures the research model's picks: an owner-only page, so customers never receive the link. */}
          <NavLinks locale={locale} label={m.nav.etfTrackRecord} sectionLabel={m.nav.funds} lock={lock} audience="owner" items={[{ href: "/etf/track-record", text: m.nav.etfTrackRecord, icon: "track" }]} />
          {f.MARKETS_VIEWS && <NavLinks locale={locale} label={sections.marketsCalendar} sectionLabel={sections.marketsCalendar} lock={lock} separator items={marketItems.map((item) => ({ ...item, tier: "plus" }))} />}
          <NavLinks locale={locale} label={m.nav.learn} sectionLabel={m.nav.learn} lock={lock} audience="member" items={learnItems} />
        </div>
        <div className="side-foot">
          <IdentityPanel locale={locale} auth={f.AUTH} />
          {flags().WAITLIST && (
            <IntentLink className="button cta side-cta" href={`/${locale}/pricing`}>
              <span className="nav-text">{getLaunchMessages(locale).landing.ctaWaitlist}</span>
              <IconArrowRight />
            </IntentLink>
          )}
          <div className="header-tools">
            <LanguageSwitch locale={locale} target={target} name={m.language.otherName} action={m.language.otherAction} cookie={localeCookie} />
            <ThemeToggle toDark={m.theme.toDark} toLight={m.theme.toLight} generic={m.theme.generic} />
          </div>
        </div>
      </div>
    </header>
  );
}

/**
 * Site footer. `data` for the sample or live note; static marketing pages pass false, so their HTML never
 * holds data read at build time.
 */
export function Footer({ locale, data: withData = true }: { locale: Locale; data?: boolean }) {
  const m = getMessages(locale);
  const sample = process.env.DATA_MODE === "fixture";
  return (
    <footer className="site-footer">
      <div className="frame footer-inner">
        <p className="footer-note">
          <BrandMark />
          {withData ? <span>{sample ? m.footer.note : m.footer.liveNote}</span> : <span>InvestBuddy</span>}
          {withData && sample && <span className="stamp">{m.common.sample}</span>}
        </p>
        <p className="footer-built">{getKitMessages(locale).shell.builtFor}</p>
        <nav aria-label={m.footer.legal} className="footer-links">
          <Link href={`/${locale}/methodology`} prefetch={false}>{m.footer.methodology}</Link>
          <Link href={`/${locale}/legal/privacy`} prefetch={false}>{m.footer.privacy}</Link>
          <Link href={`/${locale}/legal/terms`} prefetch={false}>{m.footer.terms}</Link>
          <Link href={`/${locale}/legal/disclaimer`} prefetch={false}>{m.footer.disclaimer}</Link>
        </nav>
        <p className="disclaimer footer-disclaimer">{getLegalMessages(locale).short}</p>
        <p className="footer-version">{process.env.APP_VERSION || "dev"}</p>
      </div>
    </footer>
  );
}
