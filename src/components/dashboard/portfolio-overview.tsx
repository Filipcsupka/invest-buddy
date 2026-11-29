import { DataStatus } from "@/components/data-status";
import { SampleStamp } from "@/components/operator-disclosure";
import { PaywallSegment } from "@/components/paywall-segment";
import { PerformanceChart, PerformanceKpis, summarize } from "@/components/portfolio-chart";
import { AreaChip, CountUp, DataTable } from "@/components/kit";
import { stale } from "@/data/store";
import { fill, formatDate, formatNumber, getMessages, type Locale } from "@/i18n";
import { dashboardCopy } from "@/i18n/dashboard-messages";
import { getRecordPagesMessages } from "@/i18n/record-pages-messages";
import { classSummaries, type ClassSummary } from "@/portfolio/asset-class";
import type { IndexedSeries } from "@/portfolio/history";
import type { PortfolioSnapshot } from "@/portfolio/model";
import type { Viewer } from "@/viewer/viewer";
import styles from "./portfolio-overview.module.css";

export const MIN_POINTS = 5;
export const HOLDINGS_SHOWN = 5;

export function fixtureSeries(series: PortfolioSnapshot["series"]): IndexedSeries {
  const end = series.at(-1);
  return { points: series.map((p) => ({ date: p.date, portfolio: p.nav, benchmark: p.benchmark })), twrPercent: end ? Number((end.nav - 100).toFixed(2)) : null, benchmarkPercent: end ? Number((end.benchmark - 100).toFixed(2)) : null };
}

const signed = (locale: Locale, value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatNumber(locale, Math.abs(value), 2)} %`;

function ClassCard({ locale, summary }: { locale: Locale; summary: ClassSummary }) {
  const d = dashboardCopy(locale);
  const empty = summary.count === 0;
  return (
    <article className={`kit-card ${styles.classCard}`} data-asset-class={summary.assetClass}>
      <AreaChip locale={locale} area={summary.assetClass} />
      {empty && summary.assetClass === "etf" ? <p className={styles.classEmpty}>{d.noEtf}</p> : <dl className={styles.classFigures}>
        <div className={styles.classMain}><dt>{d.share}</dt><dd className="num">{formatNumber(locale, summary.sharePercent, 1)} %</dd></div>
        <div><dt>{d.costReturn}</dt><dd className="num">{summary.costReturnPercent == null ? d.noValue : signed(locale, summary.costReturnPercent)}</dd></div>
        <div><dt>{d.positions}</dt><dd className="num"><CountUp value={summary.count} locale={locale} /></dd></div>
      </dl>}
    </article>
  );
}

export function PortfolioOverview({ locale, snapshot, indexed, viewer }: { locale: Locale; snapshot: PortfolioSnapshot | null; indexed: IndexedSeries | null; viewer: Viewer }) {
  const m = getMessages(locale);
  const d = dashboardCopy(locale);
  const rp = getRecordPagesMessages(locale).portfolio;
  if (!snapshot) return (
    <section className={styles.section} aria-labelledby="portfolio-title" data-portfolio="">
      <div className={styles.head}><h2 id="portfolio-title" className={styles.title}>{m.portfolio.title}</h2></div>
      <DataStatus locale={locale} lastUpdated={null} stale={false} />
    </section>
  );
  const points = indexed?.points ?? [];
  const enough = points.length >= MIN_POINTS;
  const first = points[0]?.date ?? snapshot.asOf;
  const last = points.at(-1);
  const summary = enough ? summarize(points) : null;
  const ranked = [...snapshot.weights].sort((x, y) => y.weightPercent - x.weightPercent);
  const topThree = ranked.slice(0, 3).reduce((sum, position) => sum + position.weightPercent, 0);
  const pct = (value: number) => `${formatNumber(locale, value, 1)} %`;
  const shown = ranked.slice(0, HOLDINGS_SHOWN);
  return (
    <section className={styles.section} aria-labelledby="portfolio-title" data-portfolio="">
      <header className={styles.head}>
        <div className={styles.titleRow}>
          <h2 id="portfolio-title" className={styles.title}>{m.portfolio.title}</h2>
          {snapshot.sample && <SampleStamp text={m.common.sample} />}
        </div>
        <p className={styles.lede}>{snapshot.sample ? m.portfolio.lede : m.portfolio.liveLede}</p>
        <div className={styles.meta}>
          <span className={styles.pill}>{fill(m.portfolio.asOf, { date: formatDate(locale, snapshot.asOf) })}</span>
          <span className={styles.pill}>{m.portfolio.delay}</span>
          <DataStatus locale={locale} lastUpdated={snapshot.asOf} stale={stale(snapshot.asOf)} />
        </div>
      </header>
      <PaywallSegment id="portfolio-performance" viewer={viewer} locale={locale}><div className={`kit-card ${styles.feature}`} data-tone="navy" id="portfolio-chart">
        <p className={styles.since}>{fill(m.portfolio.chartTitle, { date: formatDate(locale, first) })}</p>
        {enough && last ? <>
          {summary && <PerformanceKpis locale={locale} summary={summary} text={{ current: m.portfolio.kpiCurrent, since: m.portfolio.kpiSince, benchmark: m.portfolio.kpiBenchmark, difference: m.portfolio.kpiDifference, ahead: m.portfolio.kpiAhead, behind: m.portfolio.kpiBehind, drawdown: m.portfolio.kpiDrawdown }} />}
          <figure className={styles.figure}>
            <PerformanceChart locale={locale} points={points} label={m.portfolio.chartAria} />
            <figcaption className="portfolio-legend"><span>{m.portfolio.portfolioLine}</span><span>{m.portfolio.benchmarkLine}</span></figcaption>
          </figure>
          <p className={styles.note}>{snapshot.sample ? m.portfolio.chartNote : m.portfolio.liveChartNote}</p>
        </> : <p className={styles.note}>{fill(m.portfolio.historyBuilding, { date: formatDate(locale, first), n: points.length })}</p>}
        {indexed?.twrPercent != null && last && <p className={styles.note}>{formatDate(locale, first)} – {formatDate(locale, last.date)} · {m.portfolio.twrSince}: {formatNumber(locale, indexed.twrPercent, 2)} %{indexed.benchmarkPercent != null && <> · {m.portfolio.benchmarkSince}: {formatNumber(locale, indexed.benchmarkPercent, 2)} %</>}</p>}
      </div></PaywallSegment>
      <p className={styles.disclosure}>{snapshot.sample ? m.portfolio.sampleDisclosure : m.portfolio.disclosure}</p>
      <PaywallSegment id="portfolio-weights" viewer={viewer} locale={locale}><div className={styles.split}>
        <div className={styles.classes} role="group" aria-label={d.classesLabel}>
          {classSummaries(snapshot).map((item) => <ClassCard key={item.assetClass} locale={locale} summary={item} />)}
          <p className={styles.classNote}>{d.classesNote}</p>
        </div>
        {ranked.length > 0 && <div className={`kit-card ${styles.holdings}`} id="portfolio-weights">
          <dl className={styles.holdingFigures}>
            <div><dt>{rp.positions}</dt><dd className="num"><CountUp value={ranked.length} locale={locale} /></dd></div>
            <div><dt>{rp.largest}</dt><dd className="num">{pct(ranked[0].weightPercent)} <span className={styles.symbol}>{ranked[0].symbol}</span></dd></div>
            <div><dt>{rp.topThree}</dt><dd className="num">{pct(topThree)}</dd></div>
          </dl>
          <DataTable label={m.portfolio.weightsTitle} density="compact" bounded={false} className={styles.weights}>
            <colgroup><col className={styles.rankCol} /><col /><col className={styles.weightCol} /><col className={styles.barCol} /></colgroup>
            <thead><tr><th scope="col" className="num">#</th><th scope="col">{m.portfolio.symbol}</th><th scope="col" className="num">{m.portfolio.weight}</th><th scope="col"><span className="visually-hidden">{m.portfolio.weight}</span></th></tr></thead>
            <tbody>{shown.map((position, index) => <tr key={position.symbol}><td className="num">{index + 1}</td><th scope="row">{position.symbol}</th><td className="num">{pct(position.weightPercent)}</td><td aria-hidden="true"><span className={styles.bar}><span style={{ width: `${Math.max(0, Math.min(100, position.weightPercent))}%` }} /></span></td></tr>)}</tbody>
          </DataTable>
          <p className={styles.note}>{fill(d.holdingsNote, { n: shown.length, total: ranked.length })}</p>
        </div>}
      </div></PaywallSegment>
    </section>
  );
}
