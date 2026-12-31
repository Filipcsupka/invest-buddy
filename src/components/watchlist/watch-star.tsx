"use client";
import type { WatchlistMessages } from "@/i18n/watchlist-messages";
import { watchlistLimit } from "./store";
import { useWatchlist } from "./use-watchlist";
import styles from "./watchlist.module.css";

export function WatchStar({ ticker, labels }: { ticker: string; labels: Pick<WatchlistMessages, "star" | "full"> }) {
  const { tickers, full, toggle } = useWatchlist();
  const pressed = tickers.includes(ticker.toUpperCase());
  const blocked = full && !pressed;
  const name = labels.star.replace("{ticker}", ticker);
  const label = blocked ? `${name}. ${labels.full.replace("{max}", String(watchlistLimit))}` : name;
  return (
    <button type="button" className={styles.star} aria-pressed={pressed} aria-disabled={blocked || undefined} aria-label={label} title={label} onClick={() => toggle(ticker)}>
      <svg width="18" height="18" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="m8 1.75 1.9 3.95 4.35.6-3.17 3.02.78 4.33L8 11.55l-3.86 2.1.78-4.33L1.75 6.3l4.35-.6z" />
      </svg>
    </button>
  );
}
