import type { ReactNode } from "react";
import { figure, formatUtcTime } from "@/app/[locale]/(app)/economy/format";
import flow from "@/app/[locale]/(app)/economy/flow.module.css";
import { compact, day, percentOf, signedPercent } from "@/app/[locale]/(app)/indices/_components/format";
import marketStyles from "@/app/[locale]/(app)/indices/_components/markets.module.css";
import ideaStyles from "@/components/idea-card.module.css";
import { InsiderPanel } from "@/components/insider-panel";
import { DataTable } from "@/components/kit/data-table";
import { SampleStamp } from "@/components/operator-disclosure";
import { KpiCard, KpiRow, RecordCard } from "@/components/record-parts";
import { ChipTag, type Chip } from "@/components/welcome/chip";
import { Chip as StateChip } from "@/components/welcome/glyphs";
import { SAMPLE_COMPANIES, sampleRows } from "@/components/welcome/sample-data";
import { fill, formatDate, formatNumber, getMessages, type Locale } from "@/i18n";
import { getFlowMessages } from "@/i18n/flow-messages";
import { getMarketsMessages } from "@/i18n/markets-messages";
import { getPreviewMessages, type PreviewMessages } from "@/i18n/preview-messages";
import { getRecordPagesMessages } from "@/i18n/record-pages-messages";
import {
  SAMPLE_EVENT_DATE, SAMPLE_EVENT_TICKERS, SAMPLE_FILINGS, SAMPLE_INSIDER_TICKER, SAMPLE_LIST,
  SAMPLE_LIST_DATE, SAMPLE_LIST_PRESET, SAMPLE_NEWS, SAMPLE_TRADES,
} from "./sample-figures";
import styles from "./preview.module.css";

export type TierChip = { chip: Chip; label: string };
type ViewProps = { locale: Locale; tier: TierChip };

const companyName = (ticker: string) => SAMPLE_COMPANIES.find((company) => company.ticker === ticker)?.name ?? ticker;

function SampleCard({ id, title, locale, tier, flush = true, className, children }: ViewProps & { id: string; title: string; flush?: boolean; className?: string; children: ReactNode }) {
  return (
    <RecordCard id={id} title={title} flush={flush} className={className} meta={<><ChipTag chip={tier.chip} label={tier.label} /><SampleStamp text={getPreviewMessages(locale).stamp} /></>}>
      {children}
    </RecordCard>
  );
}

function InsidersSample({ locale, tier }: ViewProps) {
  const t = getPreviewMessages(locale).insiders;
  const rp = getRecordPagesMessages(locale).insiders;
  const events = SAMPLE_FILINGS.map((event, i) => ({ ...event, ownerName: t.people[i] ?? null }));
  const count = (code: string) => formatNumber(locale, events.filter((event) => event.code === code).length);
  return (
    <>
      <KpiRow count={3}>
        <KpiCard featured label={rp.filings}>{formatNumber(locale, events.length)}</KpiCard>
        <KpiCard label={rp.purchases}>{count("P")}</KpiCard>
        <KpiCard label={rp.sales}>{count("S")}</KpiCard>
      </KpiRow>
      <SampleCard id="sample-insiders" title={t.title} locale={locale} tier={tier}>
        <div className={styles.panel}><InsiderPanel locale={locale} events={events} ticker={SAMPLE_INSIDER_TICKER} /></div>
      </SampleCard>
    </>
  );
}

function NewsSample({ locale, tier }: ViewProps) {
  const m = getFlowMessages(locale);
  const n = m.news;
  const t = getPreviewMessages(locale).news;
  return (
    <SampleCard id="sample-news" title={t.title} locale={locale} tier={tier}>
      <DataTable label={t.title} density="compact">
        <thead><tr><th scope="col">{n.published}</th><th scope="col">{n.headline}</th><th scope="col">{n.tickers}</th><th scope="col" className="num">{n.polarity}</th></tr></thead>
        <tbody>{SAMPLE_NEWS.map((item, i) => <tr key={item.publishedAt}>
          <td className={flow.when}><time dateTime={item.publishedAt}>{formatUtcTime(locale, item.publishedAt)}</time></td>
          <th scope="row">{t.headlines[i]}</th>
          <td><span className={flow.chips}>{item.symbols.map((symbol) => <span key={symbol} className={flow.chip}>{symbol}</span>)}</span></td>
          <td className="num">{figure(locale, item.polarity, m.common.dash)}</td>
        </tr>)}</tbody>
      </DataTable>
    </SampleCard>
  );
}

function CongressSample({ locale, tier }: ViewProps) {
  const m = getFlowMessages(locale);
  const c = m.congress;
  const t = getPreviewMessages(locale).congress;
  const total = (type?: string) => formatNumber(locale, SAMPLE_TRADES.filter((trade) => !type || trade.type === type).length);
  return (
    <>
      <KpiRow count={4}>
        <KpiCard featured label={c.kpiTrades}>{total()}</KpiCard>
        <KpiCard label={c.kpiMembers}>{formatNumber(locale, new Set(SAMPLE_TRADES.map((trade) => trade.letter)).size)}</KpiCard>
        <KpiCard label={c.kpiPurchases}>{total("purchase")}</KpiCard>
        <KpiCard label={c.kpiSales}>{total("sale")}</KpiCard>
      </KpiRow>
      <SampleCard id="sample-congress" title={t.title} locale={locale} tier={tier}>
        <DataTable label={t.title} density="compact">
          <thead><tr>
            <th scope="col">{c.disclosed}</th><th scope="col">{c.traded}</th><th scope="col">{c.member}</th><th scope="col">{c.asset}</th>
            <th scope="col">{c.type}</th><th scope="col">{c.owner}</th><th scope="col">{c.amount}</th>
          </tr></thead>
          <tbody>{SAMPLE_TRADES.map((trade) => <tr key={`${trade.letter}-${trade.symbol}`}>
            <td className={flow.when}><time dateTime={trade.disclosed}>{formatDate(locale, trade.disclosed)}</time>{trade.late ? <span className={flow.late}>{c.late}</span> : null}</td>
            <td className={flow.when}><time dateTime={trade.traded}>{formatDate(locale, trade.traded)}</time></td>
            <th scope="row">{fill(t.member, { letter: trade.letter })}<span className={flow.muted}> ({c.chambers[trade.chamber]})</span></th>
            <td><span className={flow.chip}>{trade.symbol}</span><span className={flow.muted}> {companyName(trade.symbol)}</span></td>
            <td>{c.types[trade.type]}</td>
            <td>{t.owners[trade.owner]}</td>
            <td className={flow.when}>{trade.amount}</td>
          </tr>)}</tbody>
        </DataTable>
      </SampleCard>
    </>
  );
}

function IdeasSample({ locale, tier }: ViewProps) {
  const m = getMessages(locale);
  const t = getPreviewMessages(locale).ideas;
  const rows = sampleRows();
  return (
    <SampleCard id="sample-ideas" title={t.title} locale={locale} tier={tier} flush={false} className="rp-bare">
      <div className="rp-ideas">
        {SAMPLE_EVENT_TICKERS.map((ticker, i) => {
          const row = rows.find((item) => item.company.ticker === ticker);
          const item = t.items[i]!;
          return (
            <article key={ticker} className={ideaStyles.card} aria-labelledby={`sample-idea-${ticker}`}>
              <h3 id={`sample-idea-${ticker}`} className={ideaStyles.headline}>{ticker} · {t.event} · {formatDate(locale, SAMPLE_EVENT_DATE)}</h3>
              <p className={ideaStyles.meta}>{companyName(ticker)}{row ? <StateChip state={row.state} label={m.states[row.state]} /> : null}</p>
              <section aria-label={m.ideas.whatHappened}>
                <h4 className={ideaStyles.label}>{m.ideas.whatHappened}</h4>
                <ul className={ideaStyles.list}>{item.happened.map((line) => <li key={line}>{line}</li>)}</ul>
              </section>
              <section aria-label={m.ideas.evidence}>
                <h4 className={ideaStyles.label}>{m.ideas.evidence}</h4>
                <ul className={ideaStyles.links}>{item.evidence.map((line) => <li key={line}>{line}</li>)}</ul>
              </section>
            </article>
          );
        })}
      </div>
    </SampleCard>
  );
}

function ScreenerSample({ locale, tier }: ViewProps) {
  const m = getMarketsMessages(locale);
  const t = getPreviewMessages(locale).screener;
  const name = m.screener.names[SAMPLE_LIST_PRESET];
  return (
    <SampleCard id="sample-screener" title={t.title} locale={locale} tier={tier}>
      <p className={styles.listName}>{name} · {fill(m.screener.runOn, { date: day(locale, SAMPLE_LIST_DATE), n: SAMPLE_LIST.length })}</p>
      <DataTable label={`${m.screener.table}: ${name}`} density="compact">
        <thead><tr>
          <th scope="col" className="num">{m.screener.rank}</th><th scope="col">{m.screener.code}</th><th scope="col">{m.screener.sector}</th>
          <th scope="col" className="num">{m.screener.close}</th><th scope="col" className="num">{m.screener.change1d}</th><th scope="col" className="num">{m.screener.change5d}</th>
          <th scope="col" className="num">{m.screener.marketCap}</th><th scope="col" className="num">{m.screener.dividendYield}</th><th scope="col" className="num">{m.screener.avgVolume}</th>
        </tr></thead>
        <tbody>{SAMPLE_LIST.map((row, i) => <tr key={row.ticker}>
          <td className="num">{i + 1}</td>
          <th scope="row">{row.ticker}<span className={marketStyles.code}>{companyName(row.ticker)}</span></th>
          <td>{t.sectors[row.sector]}</td>
          <td className="num">{formatNumber(locale, row.close, 2)}</td>
          <td className="num">{signedPercent(locale, row.change1d)}</td>
          <td className="num">{signedPercent(locale, row.change5d)}</td>
          <td className="num">{compact(locale, row.marketCap)}</td>
          <td className="num">{percentOf(locale, row.dividendYield)}</td>
          <td className="num">{compact(locale, row.avgVolume)}</td>
        </tr>)}</tbody>
      </DataTable>
    </SampleCard>
  );
}

const views = {
  insiders: { note: "filings", View: InsidersSample },
  news: { note: "headlines", View: NewsSample },
  congress: { note: "trades", View: CongressSample },
  ideas: { note: "events", View: IdeasSample },
  screener: { note: "companies", View: ScreenerSample },
} as const satisfies Record<string, { note: keyof PreviewMessages["notes"]; View: (props: ViewProps) => ReactNode }>;

export type SampleArea = keyof typeof views;
export const isSampleArea = (key: string | undefined): key is SampleArea => key !== undefined && Object.prototype.hasOwnProperty.call(views, key);
export const sampleAreaNote = (locale: Locale, area: SampleArea) => getPreviewMessages(locale).notes[views[area].note];

export function AreaSample({ locale, area, tier }: ViewProps & { area: SampleArea }) {
  const { View } = views[area];
  return <div className={styles.stack}><View locale={locale} tier={tier} /></div>;
}
