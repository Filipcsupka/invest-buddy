import { etfDetail } from "@/db/etf";
import { etfCatalogDetail } from "@/db/etf-catalog";
import { readEtfFundView } from "@/db/etf-view";
import { isEtfTab } from "@/components/etf/tabs";

const HOLDINGS_PAGE_SIZE = 50;

export const validFundKey = (key: string) => /^[A-Za-z0-9:._-]{1,80}$/.test(key);

export function decodedFundKey(key: string): string {
  try { return decodeURIComponent(key); } catch { return ""; }
}

export const validPickSymbol = (symbol: string) => /^[A-Za-z0-9.-]{1,12}$/.test(symbol);

export const holdingsPageNumber = (raw: string | undefined) => (raw && /^[1-9]\d*$/.test(raw) ? Number(raw) : 1);

export const holdingsPageExists = (page: number, total: number) => page <= Math.max(1, Math.ceil(total / HOLDINGS_PAGE_SIZE));

export async function etfPageExists(area: string, search: URLSearchParams): Promise<boolean> {
  const [, page, rawKey, tab] = area.split("/");
  if (!page || page === "track-record") return true;
  try {
    if (page !== "fund" || !rawKey) return validPickSymbol(page) && (await etfDetail(page.toUpperCase())) !== null;
    const key = decodedFundKey(rawKey);
    if (!validFundKey(key) || (tab !== undefined && !isEtfTab(tab))) return false;
    const result = await etfCatalogDetail(key.toUpperCase());
    if (!result) return false;
    const pages = search.getAll("page");
    const holdingsPage = tab === "holdings" && pages.length === 1 ? holdingsPageNumber(pages[0]) : 1;
    if (holdingsPage === 1) return true;
    const view = await readEtfFundView(result.fund, "holdings", undefined, holdingsPage);
    return holdingsPageExists(holdingsPage, view.holdingsTotal);
  } catch {
    return true;
  }
}
