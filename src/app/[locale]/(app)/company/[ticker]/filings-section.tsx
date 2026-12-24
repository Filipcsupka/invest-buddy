import { InsiderPanel } from "@/components/insider-panel";
import { SectionHead } from "@/components/kit";
import { PaywallSegment } from "@/components/paywall-segment";
import { flags } from "@/config/flags";
import type { InsiderEvent } from "@/db/insiders";
import type { Locale } from "@/i18n";
import { getCompanyTabsMessages } from "@/i18n/company-tabs-messages";
import { marketsViewable } from "@/markets/gate";
import { canSeeStockData, type Viewer } from "@/viewer/get-viewer";
import { viewerInsiderEvents } from "../../insiders/events";

export async function companyFilings(ticker: string, viewer: Viewer): Promise<InsiderEvent[] | null> {
  if (!flags().INSIDERS_PAGE || !canSeeStockData(viewer)) return null;
  if (flags().MARKETS_VIEWS && !marketsViewable(viewer)) return null;
  return viewerInsiderEvents(viewer, ticker);
}

export function FilingsSection({ locale, ticker, events, viewer }: { locale: Locale; ticker: string; events: InsiderEvent[]; viewer: Viewer }) {
  const t = getCompanyTabsMessages(locale);
  return (
    <section className="co-card co-filings" aria-labelledby="filings" data-o="9">
      <SectionHead id="filings" title={t.filingsTitle} lede={t.filingsLede} rule="quiet" />
      <PaywallSegment id="insiders-history" viewer={viewer} locale={locale}><div><InsiderPanel locale={locale} events={events} ticker={ticker} /></div></PaywallSegment>
    </section>
  );
}
