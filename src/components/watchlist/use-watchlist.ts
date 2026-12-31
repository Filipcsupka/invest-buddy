"use client";
import { useSyncExternalStore } from "react";
import { watchlist, watchlistLimit } from "./store";

const serverTickers: readonly string[] = [];
const serverSnapshot = () => serverTickers;

export function useWatchlist() {
  const tickers = useSyncExternalStore(watchlist.subscribe, watchlist.snapshot, serverSnapshot);
  return { tickers, full: tickers.length >= watchlistLimit, toggle: watchlist.toggle };
}
