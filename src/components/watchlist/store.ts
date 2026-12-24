export const watchlistKey = "ib-watchlist-v1";
export const watchlistLimit = 200;

const tickerPattern = /^[A-Z0-9][A-Z0-9._-]{0,19}$/;
const none: readonly string[] = [];

type Host = Pick<Window, "addEventListener" | "removeEventListener"> & { localStorage: Pick<Storage, "getItem" | "setItem"> };
export type ToggleResult = "added" | "removed" | "full" | "invalid";

export function normalizeTicker(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const ticker = value.trim().toUpperCase();
  return tickerPattern.test(ticker) ? ticker : null;
}

export function parseWatchlist(raw: string | null): readonly string[] {
  if (!raw) return none;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return none;
  }
  if (!Array.isArray(value)) return none;
  const tickers = new Set(value.map(normalizeTicker).filter((ticker) => ticker !== null));
  return [...tickers].slice(0, watchlistLimit);
}

export function createWatchlistStore(host: () => Host) {
  const listeners = new Set<() => void>();
  let raw: string | null = null;
  let tickers = none;
  let loaded = false;
  let writable = true;

  const refresh = () => {
    loaded = true;
    if (!writable) return;
    try {
      const stored = host().localStorage.getItem(watchlistKey);
      if (stored === raw) return;
      raw = stored;
      tickers = parseWatchlist(stored);
    } catch {
      writable = false;
    }
  };
  const emit = () => {
    for (const listener of listeners) listener();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== watchlistKey) return;
    writable = true;
    refresh();
    emit();
  };

  const snapshot = () => {
    if (!loaded) refresh();
    return tickers;
  };
  const subscribe = (listener: () => void) => {
    if (listeners.size === 0) {
      host().addEventListener("storage", onStorage);
      refresh();
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) host().removeEventListener("storage", onStorage);
    };
  };
  const toggle = (value: string): ToggleResult => {
    const ticker = normalizeTicker(value);
    if (!ticker) return "invalid";
    refresh();
    const present = tickers.includes(ticker);
    if (!present && tickers.length >= watchlistLimit) {
      emit();
      return "full";
    }
    tickers = present ? tickers.filter((item) => item !== ticker) : [...tickers, ticker];
    raw = JSON.stringify(tickers);
    try {
      host().localStorage.setItem(watchlistKey, raw);
    } catch {
      writable = false;
    }
    emit();
    return present ? "removed" : "added";
  };
  return { snapshot, subscribe, toggle };
}

export const watchlist = createWatchlistStore(() => window);
