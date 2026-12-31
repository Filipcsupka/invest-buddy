import { flags } from "@/config/flags";
import { latestMarketCaps } from "@/db/market-cap";
import { getViewer } from "@/viewer/get-viewer";
import { isOwner, type Viewer } from "@/viewer/viewer";

export function marketCapViewable(viewer: Viewer, env: Record<string, string | undefined> = process.env): boolean {
  return flags(env).MARKETS_VIEWS && isOwner(viewer) && !viewer.preview;
}

export async function ownerMarketCaps(tickers: readonly string[]): Promise<Map<string, number>> {
  let viewable = false;
  try {
    viewable = marketCapViewable(await getViewer());
  } catch {
    viewable = false;
  }
  return viewable ? latestMarketCaps(tickers) : new Map<string, number>();
}
