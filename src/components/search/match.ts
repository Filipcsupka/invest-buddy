export type SearchTicker = { ticker: string; name: string; href: string };
export type SearchPage = { name: string; href: string };
export type SearchHit = { ticker?: string; name: string; href: string; score: number };
export type SearchGroup = { kind: "tickers" | "pages"; items: SearchHit[] };

export const tickerResultLimit = 8;
export const pageResultLimit = 5;

const words = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const compact = (text: string) => text.replaceAll(" ", "");

function subsequenceSpan(needle: string, text: string): number | null {
  let best: number | null = null;
  for (let start = text.indexOf(needle[0]); start >= 0; start = text.indexOf(needle[0], start + 1)) {
    if (start > 0 && text[start - 1] !== " ") continue;
    let at = start;
    for (let i = 1; i < needle.length && at >= 0; i += 1) at = text.indexOf(needle[i], at + 1);
    if (at < 0) break;
    const span = at - start + 1;
    if (best === null || span < best) best = span;
  }
  return best;
}

function nameScore(query: string, name: string): number {
  if (name === query) return 900;
  if (name.startsWith(query)) return 700;
  const spaced = ` ${name}`;
  if (query.split(" ").every((token) => spaced.includes(` ${token}`))) return 600;
  if (query.length < 2) return 0;
  if (name.includes(query)) return 400;
  const needle = compact(query);
  const span = subsequenceSpan(needle, name);
  return span !== null && span <= needle.length * 2 + 1 ? 200 - (span - needle.length) : 0;
}

export function scoreMatch(query: string, entry: { ticker?: string; name: string }): number {
  const wanted = words(query);
  if (!wanted) return 0;
  const byName = nameScore(wanted, words(entry.name));
  if (!entry.ticker) return byName;
  const ticker = compact(words(entry.ticker));
  const symbol = compact(wanted);
  if (ticker === symbol) return 1000;
  if (ticker.startsWith(symbol)) return Math.max(byName, 800 - (ticker.length - symbol.length));
  if (symbol.length > 1 && ticker.includes(symbol)) return Math.max(byName, 500);
  return byName;
}

function rank(query: string, entries: readonly { ticker?: string; name: string; href: string }[], limit: number): SearchHit[] {
  return entries
    .map((entry) => ({ ...entry, score: scoreMatch(query, entry) }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || (a.ticker ?? a.name).localeCompare(b.ticker ?? b.name))
    .slice(0, limit);
}

export function searchEntries(query: string, tickers: readonly SearchTicker[], pages: readonly SearchPage[]): SearchGroup[] {
  if (!words(query)) return pages.length ? [{ kind: "pages", items: pages.map((page) => ({ ...page, score: 0 })) }] : [];
  const groups: SearchGroup[] = [
    { kind: "tickers", items: rank(query, tickers, tickerResultLimit) },
    { kind: "pages", items: rank(query, pages, pageResultLimit) },
  ];
  return groups.filter((group) => group.items.length > 0).sort((a, b) => b.items[0].score - a.items[0].score);
}
