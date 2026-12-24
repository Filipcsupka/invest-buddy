import { etfDetail } from "@/db/etf";
import { etfCatalogDetail } from "@/db/etf-catalog";
import { etfHoldingsCount, etfSource } from "@/db/etf-view";
import { isEtfTab, type EtfTab } from "@/components/etf/tabs";

const HOLDINGS_PAGE_SIZE = 50;

export const validFundKey = (key: string) => /^[A-Za-z0-9:._-]{1,80}$/.test(key);

export function decodedParam(value: string): string {
  try { return decodeURIComponent(value); } catch { return ""; }
}

export const validPickSymbol = (symbol: string) => /^[A-Za-z0-9.-]{1,12}$/.test(symbol);

export const holdingsPageNumber = (raw: string | undefined) => (raw && /^[1-9]\d*$/.test(raw) ? Number(raw) : 1);

export const holdingsPageExists = (page: number, total: number) => page <= Math.max(1, Math.ceil(total / HOLDINGS_PAGE_SIZE));

type EtfRoute = { page: "list" } | { page: "track-record" } | { page: "pick"; symbol: string } | { page: "fund"; key: string; tab?: EtfTab };

export function etfRoute(area: string): EtfRoute | null {
  const [, page, ...params] = area.split("/");
  if (!page) return { page: "list" };
  if (params.length === 0) {
    if (page === "track-record") return { page };
    const symbol = decodedParam(page);
    return validPickSymbol(symbol) ? { page: "pick", symbol: symbol.toUpperCase() } : null;
  }
  if (page !== "fund" || params.length > 2) return null;
  const [key, tab] = params.map(decodedParam);
  if (!validFundKey(key) || (tab !== undefined && !isEtfTab(tab))) return null;
  return { page, key: key.toUpperCase(), tab };
}

export async function etfPageExists(area: string, search: URLSearchParams): Promise<boolean> {
  const route = etfRoute(area);
  if (!route) return false;
  if (route.page === "list" || route.page === "track-record") return true;
  try {
    if (route.page === "pick") return (await etfDetail(route.symbol)) !== null;
    const result = await etfCatalogDetail(route.key, etfSource());
    if (!result) return false;
    const pages = search.getAll("page");
    const holdingsPage = route.tab === "holdings" && pages.length === 1 ? holdingsPageNumber(pages[0]) : 1;
    return holdingsPage === 1 || holdingsPageExists(holdingsPage, await etfHoldingsCount(result.fund.listingKey));
  } catch {
    return true;
  }
}
