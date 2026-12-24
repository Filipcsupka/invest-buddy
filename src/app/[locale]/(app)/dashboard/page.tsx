import { withPageLog } from "@/app/page-log";
import type { Metadata } from "next";
import { IntentLink } from "@/components/kit/intent-link";
import { AppPageHead, HeadDisclosure, appPageClass } from "@/components/app-page-head";
import { getHeatmapMessages } from "@/i18n/heatmap-messages";
import { SCORE_STRIP_LIMIT } from "@/components/score-strip";
import { byScore, toRankRow, toRow } from "@/components/view-model";
import { brokerSymbolsForOwner, latestPortfolio, latestScoreSummaries, portfolioIndexedSeries } from "@/data/store";
import { latestStateChanges } from "@/data/state-changes";
import { latestEtfBandChanges } from "@/data/etf-state-changes";
import { etfTopRated } from "@/db/etf-catalog";
import { MacroEvents } from "@/components/macro-events";
import { storedMacroEvents } from "@/data/macro-calendar-store";
import { DataStatus } from "@/components/data-status";
import { getViewer } from "@/viewer/get-viewer";
import { canOpenFunds, canSeeStockData, investorPath, vendorLicensed, type Viewer } from "@/viewer/viewer";
import { marketsViewable } from "@/markets/gate";
import { InvestorPaths } from "@/components/dashboard/investor-paths";
import { PlanRow } from "@/components/dashboard/plan-row";
import { SecFacts } from "@/components/welcome/sec-facts";
import { ScannerSample } from "@/components/welcome/story-visuals";
import { PortfolioOverview, fixtureSeries } from "@/components/dashboard/portfolio-overview";
import { StocksOverview } from "@/components/dashboard/stocks-overview";
import { EtfOverview } from "@/components/dashboard/etf-overview";
import { PATH_HREF, pathCards } from "@/config/investor-paths";
import { flags } from "@/config/flags";
import { currentSignals } from "@/data/held-signals";
import { fill, formatDate, getMessages, plural, type Locale } from "@/i18n";
import { pageMetadata } from "@/i18n/metadata";
import { resolveLocale, type LocaleParams } from "@/app/[locale]/locale";
import styles from "./dashboard.module.css";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const m = getMessages(locale);
  return pageMetadata(locale, "/dashboard", m.meta.dashboardTitle, m.meta.dashboardVisitorDescription);
}

/**
 * Stock data on the dashboard. The proxy does not refuse the page; this check withholds every stored stock block (scores, state
 * changes, shortlist, portfolio, market sleeves) from viewers without stock access, whatever EODHD_PRIVATE_USE says, and the page
 * then reads none of that data. Only the fixture sample universe with private use off is open to everyone (canSeeStockData).
 */
export function dashboardStockAccess(viewer: Viewer, env: Record<string, string | undefined> = process.env): boolean {
  return canSeeStockData(viewer, env);
}

/** The path cards for this viewer, or null for the owner (who sees every path). */
function pathBlock(locale: Locale, viewer: Viewer, stockAccess: boolean) {
  const path = investorPath(viewer);
  if (!path) return null;
  const indices = marketsViewable(viewer, process.env, "indices");
  const cards = pathCards({ path, signedIn: Boolean(viewer.userId) && !viewer.preview, access: { active: stockAccess, passive: canOpenFunds(viewer), overview: true }, overviewHref: indices ? PATH_HREF.overview : PATH_HREF.overviewFallback });
  return <InvestorPaths locale={locale} cards={cards} signedIn={Boolean(viewer.userId) && !viewer.preview} licensed={vendorLicensed()} />;
}

const etfData = (viewer: Viewer) => canOpenFunds(viewer) ? Promise.all([latestEtfBandChanges(), etfTopRated(SCORE_STRIP_LIMIT)]).then(([bands, top]) => ({ bands, top })) : Promise.resolve(null);

type ScoreSummaries = Awaited<ReturnType<typeof latestScoreSummaries>>;
type PortfolioSnapshot = Awaited<ReturnType<typeof latestPortfolio>>;
const sessionOf = (data: ScoreSummaries) => data.lastUpdated ?? data.rows[0]?.result.asOf ?? "";
const heldSymbols = (snapshot: PortfolioSnapshot) => new Set(snapshot?.weights.filter((position) => position.weightPercent > 0).map((position) => position.symbol.toUpperCase()) ?? []);

async function Dashboard({ params }: LocaleParams) {
  const locale = await resolveLocale(params);
  const m = getMessages(locale);
  const viewer = await getViewer();
  const stockAccess = dashboardStockAccess(viewer);
  if (!stockAccess) {
    // No stock access: the paths, the public US macro calendar and the disclosure. No score, price or portfolio read happens.
    const [macroSchedule, etf] = await Promise.all([storedMacroEvents(new Date().toISOString().slice(0, 10)), etfData(viewer)]);
    if (!viewer.userId || viewer.preview) return <div className={appPageClass}>
      <AppPageHead title={m.dashboard.title} lede={m.meta.dashboardVisitorDescription} actions={<IntentLink className="button secondary" href={`/${locale}/methodology`}>{m.nav.methodology}</IntentLink>} />
      <div className={`${styles.board} ${styles.visitor}`} data-visitor-board="">
        <ScannerSample locale={locale} />
        <MacroEvents locale={locale} schedule={macroSchedule} />
        <SecFacts locale={locale} embedded />
        <PlanRow locale={locale} />
      </div>
      <HeadDisclosure text={m.common.operatorDisclosure} />
    </div>;
    return <div className={appPageClass}>
      <AppPageHead title={m.dashboard.title} actions={<IntentLink className="button secondary" href={`/${locale}/methodology`}>{m.nav.methodology}</IntentLink>} />
      {pathBlock(locale, viewer, false)}
      {etf && <div className={styles.board}><EtfOverview locale={locale} bands={etf.bands} top={etf.top} /></div>}
      <MacroEvents locale={locale} schedule={macroSchedule} />
      <HeadDisclosure text={m.common.operatorDisclosure} />
    </div>;
  }
  const snapshotRead = latestPortfolio();
  const dataRead = latestScoreSummaries();
  const indexedRead = snapshotRead.then((snapshot) => !snapshot ? null : snapshot.sample ? fixtureSeries(snapshot.series) : portfolioIndexedSeries());
  const signalsRead = Promise.all([dataRead, snapshotRead]).then(([scores, snapshot]) => currentSignals(sessionOf(scores), scores.rows.map((row) => row.instrument.ticker), [...heldSymbols(snapshot)]));
  const [data, snapshot, indexed, signals, moved, etf, brokerSymbols] = await Promise.all([dataRead, snapshotRead, indexedRead, signalsRead, latestStateChanges(), etfData(viewer), viewer.owner ? brokerSymbolsForOwner() : Promise.resolve<Record<string, string>>({})]);
  const session = sessionOf(data);
  const held = heldSymbols(snapshot);
  const signalBySymbol = new Map(signals.map((signal) => [signal.symbol, signal]));
  const instrumentOf = (row: (typeof data.rows)[number]) => {
    const brokerSymbol = held.has(row.instrument.ticker) ? brokerSymbols[row.instrument.ticker] : undefined;
    return brokerSymbol && row.instrument.identity ? { ...row.instrument, identity: { ...row.instrument.identity, brokerSymbol } } : row.instrument;
  };
  const ranked = data.rows.map((row) => ({ row, rank: toRankRow(locale, row, signalBySymbol.get(row.instrument.ticker), held.has(row.instrument.ticker)) })).sort((a, b) => byScore(a.rank, b.rank));
  const rows = ranked.filter(({ rank }) => rank.percent !== null).slice(0, SCORE_STRIP_LIMIT)
    .map(({ row }) => toRow(locale, { ...row, instrument: instrumentOf(row) }, signalBySymbol.get(row.instrument.ticker), held.has(row.instrument.ticker)));
  const identities = new Map(data.rows.map((row) => [row.instrument.ticker, instrumentOf(row).identity]));
  const heldSignals = signals.filter((signal) => held.has(signal.symbol));
  const buy = heldSignals.filter((signal) => ["START_POSITION", "ADD", "HIGH_CONVICTION_ADD"].includes(signal.action));
  const broken = heldSignals.filter((signal) => signal.action === "THESIS_BROKEN");
  const h = getHeatmapMessages(locale);
  return <div className={appPageClass}>
    <AppPageHead title={m.dashboard.title} sample={data.sample} sampleText={m.common.sample}
      lede={data.lastUpdated ? fill(m.dashboard.lede, { date: formatDate(locale, session), count: plural(locale, data.sample ? m.plurals.sampleTickers : m.plurals.tickers, data.rows.length) }) : undefined}
      meta={<DataStatus locale={locale} lastUpdated={data.lastUpdated} stale={data.stale} />}
      actions={<><IntentLink className="button secondary" href={`/${locale}/heatmap`}>{h.navLabel}</IntentLink><IntentLink className="button secondary" href={`/${locale}/methodology`}>{m.nav.methodology}</IntentLink></>} />
    <div className={styles.board}>
      <PortfolioOverview locale={locale} snapshot={snapshot} indexed={indexed} viewer={viewer} />
      <StocksOverview locale={locale} rows={rows} total={data.rows.length} identities={identities} moved={moved} session={session} held={held} />
      {flags().ADVICE_OUTPUT && snapshot && !snapshot.sample && <section className={styles.board} aria-label={m.dashboard.heldSignalsTitle} data-held-signals="">
        <h2>{m.dashboard.heldSignalsTitle}</h2>
        <p>{m.dashboard.heldBuy}: {buy.length ? buy.map((signal) => <span key={signal.symbol}><IntentLink href={`/${locale}/company/${signal.symbol}`}>{signal.symbol}</IntentLink> <span className="tag">{m.portfolio.held}</span> </span>) : m.dashboard.heldNone}</p>
        <p>{m.dashboard.heldBroken}: {broken.length ? broken.map((signal) => <span key={signal.symbol}><IntentLink href={`/${locale}/company/${signal.symbol}`}>{signal.symbol}</IntentLink> </span>) : m.dashboard.heldNone}</p>
      </section>}
      {etf && <EtfOverview locale={locale} bands={etf.bands} top={etf.top} />}
    </div>
    <HeadDisclosure text={m.common.operatorDisclosure} />
  </div>;
}

export default withPageLog("/dashboard", Dashboard);
