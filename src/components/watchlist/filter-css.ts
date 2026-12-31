import { normalizeTicker } from "./store";

export function hiddenRowsCss(listId: string, tickers: readonly string[]): string {
  if (!/^[A-Za-z][\w-]*$/.test(listId)) return "";
  const kept = tickers.filter((ticker) => normalizeTicker(ticker) === ticker.toUpperCase()).map((ticker) => `[data-ticker="${ticker}"]`);
  return `#${listId} [data-ticker]${kept.length ? `:not(${kept.join(",")})` : ""}{display:none!important}`;
}
