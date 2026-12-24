import { searchTickers } from "@/components/search/search-tickers";
import { defaultLocale, isLocale } from "@/i18n";
import { PREVIEW_HEADER, canSeeStockData, viewerFromHeaders } from "@/viewer/get-viewer";

const SEARCH_HEADERS = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Robots-Tag": "noindex" } as const;

export async function GET(request: Request): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const requested = query.get("locale") ?? "";
  const locale = isLocale(requested) ? requested : defaultLocale;
  const headers = new Headers(request.headers);
  headers.delete(PREVIEW_HEADER);
  if (query.get("view") === "free") headers.set(PREVIEW_HEADER, "free");
  try {
    const viewer = await viewerFromHeaders(headers);
    const tickers = canSeeStockData(viewer) ? await searchTickers(locale, viewer) : [];
    return Response.json({ tickers }, { headers: SEARCH_HEADERS });
  } catch {
    return Response.json({ tickers: [] }, { status: 503, headers: SEARCH_HEADERS });
  }
}
