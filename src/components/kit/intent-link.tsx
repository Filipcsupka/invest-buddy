"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useState, type ComponentProps } from "react";

type LinkProps = Omit<ComponentProps<typeof Link>, "prefetch">;

export function createPrefetchLedger(): (navigation: unknown, href: string) => boolean {
  let currentNavigation: unknown;
  const claimed = new Set<string>();
  return (navigation, href) => {
    if (navigation !== currentNavigation) {
      currentNavigation = navigation;
      claimed.clear();
    }
    if (claimed.has(href)) return false;
    claimed.add(href);
    return true;
  };
}

const claimPrefetch = createPrefetchLedger();

function IntentReset({ onNavigate }: { onNavigate: () => void }) {
  const page = `${usePathname()}?${useSearchParams()}`;
  const [intentPage] = useState(page);
  useLayoutEffect(() => {
    if (page !== intentPage) onNavigate();
  }, [page, intentPage, onNavigate]);
  return null;
}

export function IntentLink({ onPointerEnter, onPointerLeave, onFocus, onBlur, onTouchStart, ...props }: LinkProps) {
  const [intent, setIntent] = useState(false);
  const start = (link: HTMLAnchorElement) => {
    if (claimPrefetch(window.history.state, `${link.pathname}${link.search}`)) setIntent(true);
  };
  return (
    <>
      <Link
        {...props}
        prefetch={intent ? null : false}
        onPointerEnter={(event) => { start(event.currentTarget); onPointerEnter?.(event); }}
        onPointerLeave={(event) => { setIntent(false); onPointerLeave?.(event); }}
        onFocus={(event) => { start(event.currentTarget); onFocus?.(event); }}
        onBlur={(event) => { setIntent(false); onBlur?.(event); }}
        onTouchStart={(event) => { start(event.currentTarget); onTouchStart?.(event); }}
      />
      {intent && <IntentReset onNavigate={() => setIntent(false)} />}
    </>
  );
}
