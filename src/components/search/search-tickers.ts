import { instrumentUniverse } from "@/data/store";
import type { Locale } from "@/i18n";
import { canSeeStockData, type Viewer } from "@/viewer/viewer";
import type { SearchTicker } from "./match";

export async function searchTickers(locale: Locale, viewer: Viewer): Promise<SearchTicker[]> {
  if (!canSeeStockData(viewer)) return [];
  const universe = await instrumentUniverse();
  return universe.map(({ ticker, name }) => ({ ticker, name, href: `/${locale}/company/${encodeURIComponent(ticker)}` }));
}
