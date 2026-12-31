"use client";
import { useEffect, useState } from "react";
import type { SearchMessages } from "@/i18n/search-messages";
import { useIdentity, type IdentityState } from "../auth/identity-store";
import { lockedFor, previewHref, useNavAccess, type NavItem } from "../nav-links";
import type { SearchTicker } from "./match";
import { previewRequested } from "./refresh";
import { SearchTrigger } from "./search-trigger";

export const SEARCH_URL = "/api/search";
const TICKER_LIMIT = 5000;

const isTicker = (value: unknown): value is SearchTicker => {
  if (!value || typeof value !== "object") return false;
  const { ticker, name, href } = value as Record<string, unknown>;
  return typeof ticker === "string" && typeof name === "string" && typeof href === "string" && href.startsWith("/") && !href.startsWith("//");
};

export function parseTickers(raw: unknown): SearchTicker[] {
  const list = raw && typeof raw === "object" ? (raw as { tickers?: unknown }).tickers : null;
  return Array.isArray(list) ? list.filter(isTicker).slice(0, TICKER_LIMIT).map(({ ticker, name, href }) => ({ ticker, name, href })) : [];
}

export async function loadTickers(locale: string, preview = false, request: typeof fetch = fetch): Promise<SearchTicker[] | null> {
  try {
    const response = await request(`${SEARCH_URL}?locale=${encodeURIComponent(locale)}${preview ? "&view=free" : ""}`, { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
    return response.ok ? parseTickers(await response.json()) : null;
  } catch {
    return null;
  }
}

export type LoadedTickers = { viewer: string; opening: number; tickers: readonly SearchTicker[] };
const NO_TICKERS: readonly SearchTicker[] = [];

export function viewerKey(identity: IdentityState, preview: boolean): string {
  if (identity.status !== "ready") return `${identity.status}|${preview}`;
  const { me } = identity;
  return me.kind === "customer" ? `customer|${me.email}|${me.plan}|${preview}` : `${me.kind}|${preview}`;
}

export function tickersFor(loaded: LoadedTickers | null, viewer: string, opening: number): readonly SearchTicker[] {
  return loaded && loaded.viewer === viewer && loaded.opening === opening ? loaded.tickers : NO_TICKERS;
}

export function SearchBox({ locale, items, labels, placement }: { locale: string; items: readonly NavItem[]; labels: SearchMessages; placement: "side" | "bar" }) {
  const access = useNavAccess();
  const identity = useIdentity();
  const [preview, setPreview] = useState(false);
  const [opening, setOpening] = useState(0);
  const [loaded, setLoaded] = useState<LoadedTickers | null>(null);
  const viewer = viewerKey(identity, preview);
  const pages = items.map((item) => ({ name: item.text, href: lockedFor(item, access) ? previewHref(locale, item) : `/${locale}${item.href}` }));
  useEffect(() => {
    if (!opening) return;
    let current = true;
    void loadTickers(locale, preview).then((tickers) => {
      if (current) setLoaded(tickers ? { viewer, opening, tickers } : null);
    });
    return () => {
      current = false;
    };
  }, [locale, preview, viewer, opening]);
  const refresh = () => {
    setPreview(previewRequested(window.location.search));
    setOpening((count) => count + 1);
  };
  return <SearchTrigger tickers={tickersFor(loaded, viewer, opening)} pages={pages} labels={labels} placement={placement} onRefresh={refresh} />;
}
