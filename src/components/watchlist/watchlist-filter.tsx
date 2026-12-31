"use client";
import Link from "next/link";
import { useState } from "react";
import type { WatchlistMessages } from "@/i18n/watchlist-messages";
import { useWatchlist } from "./use-watchlist";
import { hiddenRowsCss } from "./filter-css";
import styles from "./watchlist.module.css";

export function SavedTickers({ locale, tickers, label }: { locale: string; tickers: readonly string[]; label: string }) {
  if (tickers.length === 0) return null;
  return (
    <nav className={styles.saved} aria-label={label}>
      <span className={styles.savedLabel}>{label}</span>
      <ul className={styles.savedList}>
        {tickers.map((ticker) => (
          <li key={ticker}>
            <Link className="ticker" href={`/${locale}/company/${encodeURIComponent(ticker)}`} prefetch={false}>{ticker}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function WatchlistFilter({ locale, listId, tickers, labels }: { locale: string; listId: string; tickers: readonly string[]; labels: Pick<WatchlistMessages, "filter" | "empty" | "storage" | "saved"> }) {
  const saved = useWatchlist().tickers;
  const [active, setActive] = useState(false);
  const shown = tickers.filter((ticker) => saved.includes(ticker.toUpperCase()));
  return (
    <div className={styles.filter}>
      <button type="button" className={styles.chip} aria-pressed={active} aria-controls={listId} title={labels.storage} onClick={() => setActive(!active)}>
        {labels.filter} <span className={styles.count}>{shown.length}</span>
      </button>
      <p role="status" className={styles.empty}>{active && shown.length === 0 ? labels.empty : null}</p>
      <SavedTickers locale={locale} tickers={saved} label={labels.saved} />
      {active ? <style>{hiddenRowsCss(listId, shown)}</style> : null}
    </div>
  );
}
