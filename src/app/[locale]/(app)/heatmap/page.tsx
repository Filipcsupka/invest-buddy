import { withPageLog } from "@/app/page-log";
import { requireStockData } from "@/app/[locale]/(app)/owner/data/access";
import type { Metadata } from "next";
import { IntentLink } from "@/components/kit/intent-link";
import { AppPageHead, HeadDisclosure, MetaChip, appPageClass } from "@/components/app-page-head";
import { priceTone } from "@/heatmap/price-tone";
import heatToneStyles from "@/heatmap/price-tone.module.css";
import { annualRevenues } from "@/heatmap/annual-revenue";
import { SectorTreemap } from "@/heatmap/sector-treemap";
import { getTreemapMessages } from "@/heatmap/treemap-messages";
import { ownerMarketCaps } from "@/markets/market-cap-access";
import { toRankRow } from "@/components/view-model";
import { currentSignals } from "@/data/held-signals";
import { latestPortfolio, latestScores } from "@/data/store";
import { aggregateSectors, intensity, metrics, parseHeatSort, parseMetric, sortHeatCells, type HeatMetric } from "@/heatmap/aggregate";
import { fill, formatDate, getMessages, intlTag, type Locale } from "@/i18n";
import { getHeatmapMessages } from "@/i18n/heatmap-messages";
import { pageMetadata } from "@/i18n/metadata";
import { sectorLabel } from "@/i18n/score-text";
import { resolveLocale, type LocaleParams } from "@/app/[locale]/locale";
import styles from "./heatmap.module.css";

type Props = LocaleParams & { searchParams?: Promise<{ metric?: string | string[]; sort?: string | string[] }> };

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const h = getHeatmapMessages(locale);
  return pageMetadata(locale, "/heatmap", h.metaTitle, h.metaDescription);
}

/** Signed percent with the locale's own sign and decimal mark, e.g. +4.2 % or −3,1 %. Rules share is unsigned. */
function label(locale: Locale, metric: HeatMetric, value: number): string {
  return new Intl.NumberFormat(intlTag[locale], { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: metric === "rules" ? "never" : "exceptZero" }).format(value / 100);
}

function tone(metric: HeatMetric, value: number | null): string {
  if (value === null) return styles.none;
  const step = intensity(metric, value);
  if (metric === "rules") return styles[`seq${step}`];
  return priceTone(metric, value);
}

async function treemapSizing(tickers: readonly string[]) {
  const caps = await ownerMarketCaps(tickers);
  if ([...caps.values()].some((cap) => cap > 0)) return { caps, revenues: new Map<string, number>(), sizing: "marketCap" as const };
  const revenues = await annualRevenues(tickers);
  return { caps, revenues, sizing: revenues.size ? "revenue" as const : "equal" as const };
}

async function Heatmap({ params, searchParams }: Props) {
  await requireStockData();
  const locale = await resolveLocale(params);
  const m = getMessages(locale);
  const h = getHeatmapMessages(locale);
  const query = await searchParams;
  const metric = parseMetric(query?.metric);
  const sort = parseHeatSort(query?.sort);
  const [data, portfolio] = await Promise.all([latestScores(), latestPortfolio()]);
  const tickers = data.rows.map((row) => row.instrument.ticker);
  const held = new Set(portfolio?.weights.filter((row) => row.weightPercent > 0).map((row) => row.symbol.toUpperCase()) ?? []);
  const [signals, { caps, revenues, sizing }] = await Promise.all([
    currentSignals(data.lastUpdated ?? data.rows[0]?.result.asOf ?? "", tickers, [...held]),
    treemapSizing(tickers),
  ]);
  const signalBySymbol = new Map(signals.map((signal) => [signal.symbol, signal]));
  const sectors = aggregateSectors(data.rows, metric);
  const session = data.rows.map((row) => row.result.asOf).sort().at(-1) ?? "";
  const note = metric === "1m" ? h.note1m : metric === "3m" ? h.note3m : h.noteRules;
  const swatchSteps = metric === "rules" ? ["seq0", "seq1", "seq2", "seq3", "seq4"] : ["down5", "down4", "down3", "down2", "down1", "flat", "up1", "up2", "up3", "up4"];
  return <div className={appPageClass}>
    <AppPageHead title={h.title} sample={data.sample} sampleText={m.common.sample} lede={h.lede}
      meta={session ? <MetaChip>{fill(h.asOf, { date: formatDate(locale, session) })}</MetaChip> : undefined}
      actions={<><IntentLink className="button secondary" href={`/${locale}/dashboard`}>{m.nav.dashboard}</IntentLink><IntentLink className="button secondary" href={`/${locale}/stocks`}>{m.nav.stocks}</IntentLink></>} />
    <HeadDisclosure text={m.common.operatorDisclosure} />
    {data.rows.length > 0 && <section className={styles.map} aria-labelledby="sector-treemap">
      <h2 id="sector-treemap" className={styles.legendTitle}>{getTreemapMessages(locale).title}</h2>
      <SectorTreemap locale={locale} sizing={sizing} rows={data.rows.map((row) => ({ ticker: row.instrument.ticker, name: row.instrument.name, sector: row.instrument.sector, marketCap: caps.get(row.instrument.ticker) ?? null, revenue: revenues.get(row.instrument.ticker) ?? null, state: toRankRow(locale, row, signalBySymbol.get(row.instrument.ticker), held.has(row.instrument.ticker)).state }))} />
    </section>}
    <div className={styles.toolbar}>
      <nav aria-label={h.metricLabel} className={styles.toggle}>
        <span className={styles.toggleLabel}>{h.metricLabel}</span>
        <span className={styles.options}>{metrics.map((key) => <IntentLink key={key} href={`/${locale}/heatmap?metric=${key}${sort === "value" ? "&sort=value" : ""}`} aria-current={key === metric ? "true" : undefined} className={styles.option}>{h.metrics[key]}</IntentLink>)}</span>
      </nav>
      <nav aria-label={h.sortLabel} className={styles.toggle}>
        <span className={styles.toggleLabel}>{h.sortLabel}</span>
        <span className={styles.options}><IntentLink href={`/${locale}/heatmap?metric=${metric}&sort=value`} aria-current={sort === "value" ? "true" : undefined} className={styles.option}>{h.sortValue}</IntentLink><IntentLink href={`/${locale}/heatmap?metric=${metric}&sort=alpha`} aria-current={sort === "alpha" ? "true" : undefined} className={styles.option}>{h.sortAlpha}</IntentLink></span>
      </nav>
      <div className={styles.scale} aria-hidden="true">
        <span className={styles.scaleEnd}>{metric === "rules" ? h.scale.low : h.scale.down}</span>
        <span className={styles.swatches}>{swatchSteps.map((step) => <span key={step} className={`${styles.swatch} ${styles[step] ?? heatToneStyles[step]}`} />)}</span>
        <span className={styles.scaleEnd}>{metric === "rules" ? h.scale.high : h.scale.up}</span>
        <span className={styles.swatches}><span className={`${styles.swatch} ${styles.none}`} /></span>
        <span className={styles.scaleEnd}>{h.scale.none}</span>
      </div>
      <p className={styles.note}>{note}</p>
    </div>
    {sectors.length === 0 ? <p className={styles.emptyCard}>{h.empty}</p> : <div className={styles.wrap}><ul className={styles.grid}>
      {sectors.map((sector) => <li key={sector.sector} className={`${styles.sector} ${sector.cells.length >= 7 ? styles.wide : ""}`}>
        <div className={styles.sectorHead}>
          <h2 className={styles.sectorName}>{sectorLabel(locale, sector.sector)}</h2>
          <p className={`${styles.average} ${metric === "rules" ? "" : styles.priceAverage} ${tone(metric, sector.average)}`}>
            <span className={styles.averageLabel}>{h.average}</span>
            <strong>{sector.average === null ? h.noValue : <><span aria-hidden="true">{metric === "rules" ? "" : sector.average > 0 ? "↑ " : sector.average < 0 ? "↓ " : "• "}</span>{label(locale, metric, sector.average)}</>}</strong>
          </p>
          <span className={styles.distribution} aria-hidden="true">{sector.cells.map((cell) => <span key={cell.ticker} className={cell.value === null ? styles.distributionNone : metric === "rules" ? styles.distributionRules : priceTone(metric, cell.value)} />)}</span>
        </div>
        <p className={styles.meta}>{fill(h.tickers, { n: sector.counted, total: sector.cells.length })}</p>
        {sector.counted === 0 && <p className={styles.meta}>{h.sectorEmpty}</p>}
        <ul className={styles.tiles}>
          {sortHeatCells(sector.cells, sort).map((cell) => <li key={cell.ticker}>
            <IntentLink href={`/${locale}/company/${cell.ticker}`} className={`${styles.tile} ${tone(metric, cell.value)}`} title={cell.name}>
              <span className={styles.ticker}>{cell.ticker}</span>
              <span className={styles.value}>{cell.value === null ? h.noValue : <><span aria-hidden="true">{metric === "rules" ? "" : cell.value > 0 ? "↑ " : cell.value < 0 ? "↓ " : "• "}</span>{label(locale, metric, cell.value)}</>}</span>
            </IntentLink>
          </li>)}
        </ul>
      </li>)}
    </ul></div>}
    <section className={styles.legend} aria-labelledby="heatmap-legend">
      <h2 id="heatmap-legend" className={styles.legendTitle}>{h.legendTitle}</h2>
      <p>{metric === "rules" ? h.legendRules : h.legendPrice}</p>
      <p className={styles.meta}>{h.scope}</p>
      <p className={styles.meta}>{m.common.disclaimer}</p>
    </section>
  </div>;
}

export default withPageLog("/heatmap", Heatmap);
