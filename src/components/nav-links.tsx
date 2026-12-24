"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LockGlyph, SideIcon } from "./nav-icons";
import { sideStorageKey as sideKey } from "./pre-paint";
import { useIdentity } from "./auth/identity-store";
import { IntentLink } from "./kit/intent-link";
import { dialogOpen } from "./search/keyboard";
import styles from "./nav-links.module.css";

/**
 * `passive`: a locked item the Passive plan also opens (fund and market views). Stock items never set it.
 * `freeOpen`: a locked item every signed-in account opens, set only while a vendor display licence allows the free market views.
 */
export type NavItem = { href: string; text: string; icon?: string; locked?: boolean; passive?: boolean; freeOpen?: boolean; tier?: "open" | "free" | "plus" };
export type LockLabels = { open: string; free: string; plus: string; locked: string; owner: string; passive?: string; lockedPassive?: string };
/** `everyone`: all viewers. `owner`: rendered only for a confirmed owner session, so shared HTML never holds these entries. */
export type Audience = "everyone" | "owner" | "visitor" | "member";
/** Investor-path area of a sidebar group: its label, icons and current-page mark take that area colour (tokens `--area-*-nav`). */
export type NavArea = "stocks" | "etf" | "indices";

export type NavAccess = { owner: boolean; customer: boolean; plus: boolean; passive: boolean };

export function useNavAccess(): NavAccess {
  const identity = useIdentity();
  const me = identity.status === "ready" ? identity.me : null;
  return {
    owner: me?.kind === "owner",
    customer: me?.kind === "customer",
    plus: me?.kind === "customer" && (me.plan === "plus" || me.plan === "trial"),
    passive: me?.kind === "customer" && me.plan === "passive",
  };
}

export const lockedFor = (item: NavItem, access: NavAccess) => Boolean(item.locked && !access.owner && !access.plus && !(access.passive && item.passive) && !(access.customer && item.freeOpen));
export const previewHref = (locale: string, item: NavItem) => `/${locale}/plus-preview?page=${encodeURIComponent(item.href.slice(1))}`;

/** Tier chip: a lock glyph plus the tier name for an item the viewer's tier cannot open, the plain tier name otherwise. */
function Chip({ tier, label, locked }: { tier: string; label: string; locked?: boolean }) {
  return (
    <span className={styles.chip} data-tier={tier} aria-hidden="true">
      {locked && <LockGlyph />}
      <span className={styles.chipText}>{label}</span>
    </span>
  );
}

/**
 * One sidebar group. A confirmed owner sees direct links. A confirmed customer sees tier chips and, for items their tier cannot open,
 * a lock chip and a blurred label that leads to the preview. Until /api/me answers, locked items have a neutral appearance and link to
 * the preview, so the shared HTML never prefetches owner-only pages. A group with `audience="owner"` renders nothing until the owner is
 * confirmed: customers and visitors never receive those entries.
 */
export function NavLinks({ locale, label, items, sectionLabel, lock, audience = "everyone", separator = false, area }: { locale: string; label: string; sectionLabel?: string; items: NavItem[]; lock?: LockLabels; audience?: Audience; separator?: boolean; area?: NavArea }) {
  const pathname = usePathname();
  const access = useNavAccess();
  const { owner, customer, plus, passive } = access;
  const signedIn = owner || customer;
  if ((audience === "owner" && !owner) || (audience === "visitor" && signedIn) || (audience === "member" && !signedIn)) return null;
  return (
    <nav aria-label={label} className={separator ? `nav-links ${styles.separated}` : "nav-links"} data-audience={audience} data-area={area}>
      {sectionLabel && (
        <span className="nav-group nav-text">
          {sectionLabel}
          {audience === "owner" && lock && <span className={styles.groupTag}>{lock.owner}</span>}
        </span>
      )}
      {items.map((item) => {
        if (lock && lockedFor(item, access)) {
          const showLock = customer;
          const lockedLabel = item.passive ? lock.lockedPassive ?? lock.locked : lock.locked;
          return (
            <Link key={item.href} href={previewHref(locale, item)} prefetch={false} className={showLock ? styles.locked : undefined} aria-label={showLock ? `${item.text}, ${lockedLabel}` : item.text} title={showLock ? `${item.text}: ${lockedLabel}` : item.text} data-locked={showLock ? "" : undefined}>
              <SideIcon name={item.icon ?? item.href.slice(1)} />
              <span className={`nav-text${showLock ? ` ${styles.blur}` : ""}`} aria-hidden={showLock ? "true" : undefined}>{item.text}</span>
              {showLock && <Chip tier="plus" label={item.passive ? lock.passive ?? lock.plus : lock.plus} locked />}
            </Link>
          );
        }
        const href = `/${locale}${item.href}`;
        const current = pathname === href || (pathname.startsWith(`${href}/`) && !(item.href === "/etf" && pathname.startsWith(`${href}/track-record`))) || (item.href === "/stocks" && pathname.startsWith(`/${locale}/company/`));
        const tier = item.tier ?? "free";
        return (
          <IntentLink key={item.href} href={href} aria-current={current ? "page" : undefined} title={item.text}>
            <SideIcon name={item.icon ?? item.href.slice(1)} />
            <span className="nav-text">{item.text}</span>
            {customer && lock && audience !== "owner" && <Chip tier={!plus && !owner && !(passive && item.passive) && item.freeOpen ? "free" : tier} label={passive && item.passive && tier === "plus" ? lock.passive ?? lock.plus : !plus && !owner && item.freeOpen ? lock.free : lock[tier]} />}
          </IntentLink>
        );
      })}
    </nav>
  );
}

export function LanguageSwitch({ locale, target, name, action, cookie }: { locale: string; target: string; name: string; action: string; cookie: string }) {
  const pathname = usePathname();
  const rest = pathname.startsWith(`/${locale}`) ? pathname.slice(locale.length + 1) : "";
  return (
    <Link
      className="lang-switch"
      href={`/${target}${rest}`}
      prefetch={false}
      hrefLang={target}
      lang={target}
      aria-label={action}
      title={action}
      onClick={() => {
        document.cookie = `${cookie}=${target}; path=/; max-age=31536000; samesite=lax`;
      }}
    >
      <span aria-hidden="true" className="lang-code">
        {target.toUpperCase()}
      </span>
      <span className="lang-name">{name}</span>
    </Link>
  );
}

/** Mobile menu button. The panel is plain markup in the header; this only flips data-open on it. */
export function VisitorSignIn({ locale, label, className }: { locale: string; label: string; className?: string }) {
  const identity = useIdentity();
  const pathname = usePathname() ?? `/${locale}`;
  if (identity.status === "pending" || (identity.status === "ready" && identity.me.kind !== "anon")) return null;
  return <Link className={className} href={`/${locale}/sign-in?next=${encodeURIComponent(pathname)}&mode=sign-in`} prefetch={false}>{label}</Link>;
}

export function MenuToggle({ openLabel, closeLabel, controls = "side-panel" }: { openLabel: string; closeLabel: string; controls?: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  // The menu is open for the path it was opened on, so a navigation closes it without an effect.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  useEffect(() => {
    const header = button.current?.closest<HTMLElement>("header");
    if (!header) return;
    if (open) header.dataset.open = "";
    else delete header.dataset.open;
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !dialogOpen(document)) setOpenAt(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const label = open ? closeLabel : openLabel;
  return (
    <button ref={button} type="button" className="menu-toggle" aria-expanded={open} aria-controls={controls} aria-label={label} title={label} onClick={() => setOpenAt(open ? null : pathname)}>
      <SideIcon name={open ? "close" : "menu"} />
    </button>
  );
}


/** The sidebar is full from 1200px and an icon rail from 900px. A stored choice overrides that on desktop. */
function effectiveRail(): boolean {
  const stored = document.documentElement.dataset.side;
  if (stored === "rail") return true;
  if (stored === "full") return false;
  return !window.matchMedia("(min-width: 1200px)").matches;
}

/** Desktop collapse button. Hidden on phones, where the menu button and drawer do this job. */
export function SideToggle({ collapseLabel, expandLabel }: { collapseLabel: string; expandLabel: string }) {
  const [rail, setRail] = useState(false);
  useEffect(() => {
    const sync = () => setRail(effectiveRail());
    sync();
    const query = window.matchMedia("(min-width: 1200px)");
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  const label = rail ? expandLabel : collapseLabel;
  return (
    <button
      type="button"
      className="side-toggle"
      aria-expanded={!rail}
      aria-controls="side-panel"
      aria-label={label}
      title={label}
      onClick={() => {
        const next = rail ? "full" : "rail";
        document.documentElement.dataset.side = next;
        try {
          localStorage.setItem(sideKey, next);
        } catch {
          /* storage blocked: the choice lasts for this page view */
        }
        setRail(!rail);
      }}
    >
      <svg className="icon side-toggle-icon" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <rect x="3" y="4" width="14" height="12" rx="2.5" />
        <path d="M8 4v12" />
        <path className="side-toggle-chevron" d="m13.5 8.5-1.5 1.5 1.5 1.5" />
      </svg>
    </button>
  );
}
