import type { ReactNode } from "react";
import { basisPoints, figure, formatUtcTime } from "@/app/[locale]/(app)/economy/format";
import flow from "@/app/[locale]/(app)/economy/flow.module.css";
import { compact, day, level, percentOf, signedPercent, signedRatio } from "@/app/[locale]/(app)/indices/_components/format";
import indexStyles from "@/app/[locale]/(app)/indices/_components/index-pages.module.css";
import marketStyles from "@/app/[locale]/(app)/indices/_components/markets.module.css";
import etfStyles from "@/components/etf/etf.module.css";
import { millions, percent } from "@/components/etf/format";
import { BandBadge } from "@/components/etf/score";
import ideaStyles from "@/components/idea-card.module.css";
import { InsiderPanel } from "@/components/insider-panel";
import { DataTable } from "@/components/kit/data-table";
import { SampleStamp } from "@/components/operator-disclosure";
import { KpiCard, KpiRow, RecordCard } from "@/components/record-parts";
import { ChipTag, type Chip } from "@/components/welcome/chip";
import { Chip as StateChip } from "@/components/welcome/glyphs";
import { SAMPLE_COMPANIES, sampleRows } from "@/components/welcome/sample-data";
import { fill, formatDate, formatNumber, getMessages, type Locale } from "@/i18n";
import { getCalendarMessages } from "@/i18n/calendar-messages";
import { getEtfMessages } from "@/i18n/etf-messages";
import { getFlowMessages } from "@/i18n/flow-messages";
import { indexMessages } from "@/i18n/index-messages";
import { getMarketsMessages } from "@/i18n/markets-messages";
import { getPreviewMessages, type PreviewMessages } from "@/i18n/preview-messages";
import { getRecordPagesMessages } from "@/i18n/record-pages-messages";
import {
  SAMPLE_EARNINGS, SAMPLE_EVENT_DATE, SAMPLE_EVENT_TICKERS, SAMPLE_FILINGS, SAMPLE_FUND_GROUPS, SAMPLE_FUNDS, SAMPLE_INDICES, SAMPLE_INSIDER_TICKER, SAMPLE_LIST,
  SAMPLE_LIST_DATE, SAMPLE_LIST_PRESET, SAMPLE_NEWS, SAMPLE_POLICY_RATE, SAMPLE_RELEASES, SAMPLE_TRADES, SAMPLE_YIELDS,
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

function EtfSample({ locale, tier }: ViewProps) {
  const m = getEtfMessages(locale);
  const title = getPreviewMessages(locale).etf.title;
  return (
    <SampleCard id="sample-etf" title={title} locale={locale} tier={tier}>
      <DataTable label={title} density="compact" stickyFirst>
        <thead><tr>
          <th scope="col">{m.name}</th><th scope="col">{m.scoreColumn}</th><th scope="col" className="num">{m.ter}</th><th scope="col" className="num">{m.aumEur}</th>
          <th scope="col">{m.assetClass}</th><th scope="col">{m.domicile}</th><th scope="col">{m.distribution}</th><th scope="col">{m.ucits}</th>
        </tr></thead>
        <tbody>{SAMPLE_FUNDS.map((fund) => <tr key={fund.mnemonic}>
          <th scope="row">{fund.name}<span className={etfStyles.fundMeta}>{fund.mnemonic} · {fund.exchange}</span></th>
          <td><div className={etfStyles.ratingCell}>
            <span className={etfStyles.ratingLine}><strong className={etfStyles.ratingPercent}>{fund.percent}%</strong><BandBadge band={fund.band} m={m} /></span>
            <span className={etfStyles.ratingMeta}>{fill(m.scoreGroupsShort, { count: fund.groups, total: SAMPLE_FUND_GROUPS })}{fund.incomplete ? ` · ${m.scoreIncomplete}` : ""}</span>
          </div></td>
          <td className="num">{percent(locale, fund.terPct, 2)}</td>
          <td className="num">{millions(locale, fund.aumEurM)}</td>
          <td>{m[fund.assetClass]}</td>
          <td>{fund.domicile}</td>
          <td>{m[fund.distribution]}</td>
          <td>{fund.ucits ? m.yes : m.no}</td>
        </tr>)}</tbody>
      </DataTable>
    </SampleCard>
  );
}

function IndicesSample({ locale, tier }: ViewProps) {
  const m = indexMessages(locale);
  const title = getPreviewMessages(locale).indices.title;
  return (
    <SampleCard id="sample-indices" title={title} locale={locale} tier={tier}>
      <DataTable label={title} density="compact" stickyFirst>
        <thead><tr>
          <th scope="col">{m.name}</th><th scope="col">{m.rating}</th><th scope="col" className="num">{m.latestClose}</th>
          <th scope="col" className="num">{m.d1}</th><th scope="col" className="num">{m.m1}</th><th scope="col" className="num">{m.ytd}</th><th scope="col" className="num">{m.y1}</th>
        </tr></thead>
        <tbody>{SAMPLE_INDICES.map((index) => <tr key={index.code}>
          <th scope="row">{index.name}<span className={indexStyles.sub}>{index.code} · {index.currency}</span></th>
          <td>
            <strong className={indexStyles.band}>{index.band ? m.bands[index.band] : index.regime ? m.regimes[index.regime] : m.notEnough}</strong>
            {index.score === null ? null : <span className={indexStyles.sub}>{m.score} {index.score}/100</span>}
            {index.coveragePct === null ? null : <span className={indexStyles.sub}>{m.coverage} {formatNumber(locale, index.coveragePct, 0)} %</span>}
          </td>
          <td className="num">{level(locale, index.last)}</td>
          {[index.d1, index.m1, index.ytd, index.y1].map((value, i) => <td key={i} className="num">{signedRatio(locale, value)}</td>)}
        </tr>)}</tbody>
      </DataTable>
    </SampleCard>
  );
}

function EconomySample({ locale, tier }: ViewProps) {
  const m = getFlowMessages(locale);
  const e = m.economy;
  const title = getPreviewMessages(locale).economy.title;
  const rate = (tenor: string) => `${formatNumber(locale, SAMPLE_YIELDS.find((point) => point.tenor === tenor)!.rate, 2)} %`;
  return (
    <>
      <KpiRow count={4}>
        <KpiCard featured label="10Y">{rate("10Y")}</KpiCard>
        <KpiCard label="2Y">{rate("2Y")}</KpiCard>
        <KpiCard label="3M">{rate("3M")}</KpiCard>
        <KpiCard label={e.policyTitle}>{formatNumber(locale, SAMPLE_POLICY_RATE, 2)} %</KpiCard>
      </KpiRow>
      <SampleCard id="sample-economy" title={title} locale={locale} tier={tier}>
        <DataTable label={title} density="compact">
          <thead><tr>
            <th scope="col">{e.tenor}</th><th scope="col" className="num">{e.rate}</th><th scope="col" className="num">{e.weekChange}</th><th scope="col" className="num">{e.monthChange}</th>
          </tr></thead>
          <tbody>{SAMPLE_YIELDS.map((point) => <tr key={point.tenor}>
            <th scope="row">{point.tenor}</th>
            <td className="num">{formatNumber(locale, point.rate, 2)} %</td>
            <td className="num">{basisPoints(locale, e.bp, point.rate, point.weekAgo) ?? m.common.dash}</td>
            <td className="num">{basisPoints(locale, e.bp, point.rate, point.monthAgo) ?? m.common.dash}</td>
          </tr>)}</tbody>
        </DataTable>
      </SampleCard>
    </>
  );
}

function CalendarSample({ locale, tier }: ViewProps) {
  const m = getCalendarMessages(locale);
  const t = getPreviewMessages(locale).calendar;
  return (
    <>
      <SampleCard id="sample-calendar" title={t.earnings} locale={locale} tier={tier}>
        <DataTable label={t.earnings} density="compact">
          <thead><tr><th scope="col">{m.date}</th><th scope="col">{m.ticker}</th><th scope="col">{m.time}</th></tr></thead>
          <tbody>{SAMPLE_EARNINGS.map((row) => <tr key={row.ticker}><td>{row.date}</td><th scope="row">{row.ticker}</th><td>{row.session === "pre" ? m.preMarket : m.postMarket}</td></tr>)}</tbody>
        </DataTable>
      </SampleCard>
      <SampleCard id="sample-calendar-macro" title={t.macro} locale={locale} tier={tier}>
        <DataTable label={t.macro} density="compact">
          <thead><tr><th scope="col">{m.date}</th><th scope="col">{m.event}</th></tr></thead>
          <tbody>{SAMPLE_RELEASES.map((row) => <tr key={row.kind}><td>{row.date}</td><th scope="row">{m.macroKinds[row.kind]}</th></tr>)}</tbody>
        </DataTable>
      </SampleCard>
    </>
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
  etf: { note: "funds", View: EtfSample },
  indices: { note: "indices", View: IndicesSample },
  economy: { note: "figures", View: EconomySample },
  calendar: { note: "dates", View: CalendarSample },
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
