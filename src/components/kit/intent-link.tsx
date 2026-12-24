"use client";
import Link from "next/link";
import { useState, type ComponentProps } from "react";

type LinkProps = Omit<ComponentProps<typeof Link>, "prefetch">;

export function createPrefetchLedger(): (page: string, href: string) => boolean {
  let currentPage: string | undefined;
  const claimed = new Set<string>();
  return (page, href) => {
    if (page !== currentPage) {
      currentPage = page;
      claimed.clear();
    }
    if (claimed.has(href)) return false;
    claimed.add(href);
    return true;
  };
}

const claimPrefetch = createPrefetchLedger();

export function IntentLink({ onPointerEnter, onPointerLeave, onFocus, onBlur, onTouchStart, ...props }: LinkProps) {
  const [intent, setIntent] = useState(false);
  const start = (link: HTMLAnchorElement) => {
    if (claimPrefetch(window.location.pathname, `${link.pathname}${link.search}`)) setIntent(true);
  };
  return (
    <Link
      {...props}
      prefetch={intent ? null : false}
      onPointerEnter={(event) => { start(event.currentTarget); onPointerEnter?.(event); }}
      onPointerLeave={(event) => { setIntent(false); onPointerLeave?.(event); }}
      onFocus={(event) => { start(event.currentTarget); onFocus?.(event); }}
      onBlur={(event) => { setIntent(false); onBlur?.(event); }}
      onTouchStart={(event) => { start(event.currentTarget); onTouchStart?.(event); }}
    />
  );
}
