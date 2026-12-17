import { DualScores } from "./dual-scores";
import Link from "next/link";
import type { ShortlistData } from "@/data/shortlist";
import { orderedRows, widenedThemes, type LensedRow, type ModelLens } from "@/engine/model-lens";
import type { ShortlistRow } from "@/engine/shortlist";
import { SHORTLIST_CONFIG } from "@/engine/shortlist-config";
import { fill, formatDate, formatScorePercent, getMessages, intlTag, type Locale } from "@/i18n";
import { getShortlistTopMessages, themeLabel } from "@/i18n/shortlist-top-messages";
import { rowMarkers, sectorGroupLabel, ShortlistView } from "./shortlist-view";
import styles from "./shortlist-view.module.css";
import { InstrumentIdentityLine } from "./instrument-identity";

/** Model weight as text: whole percent for customers, one decimal for the owner. */
export function weightText(locale: Locale, value: number, exact: boolean): string {
  const n = new Intl.NumberFormat(intlTag[locale], { maximumFractionDigits: exact ? 1 : 0, minimumFractionDigits: exact ? 1 : 0 }).format(value);
  return locale === "sk" ? `${n} %` : `${n}%`;
}

const isLensed = (row: ShortlistRow | LensedRow): row is LensedRow => "lens" in row;

function exceptionTags(locale: Locale, row: ShortlistRow | LensedRow, data: ShortlistData): string[] {
  const t = getShortlistTopMessages(locale);
  const scores = data.scores?.[row.ticker];
  const tags: string[] = [];
  if (scores?.data && scores.data.evidenced < scores.data.maximum) tags.push(fill(t.dataCoverage, { n: scores.data.evidenced }));
  if (scores?.technical && scores.technical.evidenced < scores.technical.maximum) tags.push(fill(t.technicalCoverage, { n: scores.technical.evidenced }));
  if (isLensed(row) && row.placedByLens) tags.push(fill(t.themeOverCap, { cap: SHORTLIST_CONFIG.themeCapPercent }));
  if (isLensed(row) && row.lens?.sectorOverCap) tags.push(fill(t.sectorOverCap, { sector: sectorGroupLabel(locale, row.sector), cap: SHORTLIST_CONFIG.sectorGroupCapPercent }));
  tags.push(...rowMarkers(locale, { ...row, notAssessed: row.notAssessed.filter((id) => id !== "report") }));
  return tags;
}

/** "Model portfolio: 38% Cloud and software, 27% AI and semiconductors." plus the themes the shown names widen it with. */
export function lensSummary(locale: Locale, lens: ModelLens, shown: readonly (ShortlistRow | LensedRow)[], exact: boolean): string[] {
  const t = getShortlistTopMessages(locale);
  const cap = SHORTLIST_CONFIG.themeCapPercent;
  const list = (items: string[]) => new Intl.ListFormat(intlTag[locale], { type: "conjunction" }).format(items);
  const lines = [lens.overThemes.length
    ? fill(t.lensLine, { themes: list(lens.overThemes.map((share) => `${weightText(locale, share.weightPercent, exact)} ${themeLabel(locale, share.key)}`)) })
    : fill(t.lensNoOver, { cap })];
  const otherWeights = lens.weights.themes.filter((share) => !share.overCap && shown.some((row) => row.theme === share.key));
  if (otherWeights.length) lines.push(fill(t.lensOtherWeights, { themes: list(otherWeights.map((share) => `${weightText(locale, share.weightPercent, exact)} ${themeLabel(locale, share.key)}`)) }));
  const overSectors = lens.weights.sectors.filter((share) => share.overCap && shown.some((row) => row.sector === share.key));
  if (overSectors.length) lines.push(fill(t.lensOverSectors, { sectors: list(overSectors.map((share) => `${weightText(locale, share.weightPercent, exact)} ${sectorGroupLabel(locale, share.key)}`)) }));
  const widened = widenedThemes(shown);
  if (widened.length) lines.push(fill(t.lensWiden, { themes: list(widened.map((theme) => themeLabel(locale, theme))) }));
  return lines;
}

export function ShortlistTopPicks({ locale, data, limit, variant }: { locale: Locale; data: ShortlistData; limit: number; variant: "scanner" | "dashboard" }) {
  const t = getShortlistTopMessages(locale);
  const m = getMessages(locale);
  const state = m.status.labels.setup;
  const exact = data.exactWeights === true;
  const rows = orderedRows(data.shortlist.kept, data.lens);
  const top = rows.slice(0, limit);
  const candidates = [...data.shortlist.kept, ...data.shortlist.dropped].map((row) => row.ticker).sort();
  return <section className={styles.shortlist} aria-labelledby="shortlist-top-title" id={variant === "scanner" ? "shortlist" : undefined} data-shortlist="top">
    <div className={styles.head}>
      <h2 className={styles.title} id="shortlist-top-title">{t.title}</h2>
    </div>
    <p className={styles.note}>{fill(t.intro, { n: top.length, kept: rows.length, cap: SHORTLIST_CONFIG.themeCapPercent })}</p>
    {top.length ? <div className="table-scroll" role="region" tabIndex={0} aria-label={t.title}><table className={`screen ${styles.topTable}`}>
      <colgroup><col className={styles.rankCol} /><col className={styles.nameCol} /><col className={styles.scoreCol} /><col className={styles.scoreCol} /><col className={styles.themeCol} /><col className={styles.notesCol} /></colgroup>
      <thead><tr><th scope="col" className="num"><span className={styles.desktopScoreLabel}>{t.columns.rank}</span><span className={styles.mobileScoreLabel}>#</span></th><th scope="col">{t.columns.ticker}</th><th scope="col" className="num"><span className={styles.desktopScoreLabel}>{t.columns.company}</span><span className={styles.mobileScoreLabel}>{t.columns.companyShort}</span></th><th scope="col" className="num"><span className={styles.desktopScoreLabel}>{t.columns.technical}</span><span className={styles.mobileScoreLabel}>{t.columns.technicalShort}</span></th><th scope="col" className={styles.themeCell}>{t.columns.theme}</th><th scope="col" className={styles.notesCell}>{t.columns.notes}</th></tr></thead>
      <tbody>{top.map((row) => {
        const theme = themeLabel(locale, row.theme);
        const sector = sectorGroupLabel(locale, row.sector);
        const scores = data.scores?.[row.ticker];
        const tags = exceptionTags(locale, row, data);
        return <tr key={row.ticker} data-ticker={row.ticker} data-lens={isLensed(row) ? row.lens?.status : undefined}>
          <td className="num">{row.rank}</td>
          <th scope="row"><span className={styles.topName}><Link className="ticker" href={`/${locale}/company/${row.ticker}`}>{row.ticker}</Link><span className="company-name" title={data.names[row.ticker] ?? ""}>{data.names[row.ticker] ?? ""}</span></span>{tags.length ? <span className={`${styles.markers} ${styles.mobileNotes}`}>{tags.map((tag) => <span key={tag} className="tag">{tag}</span>)}</span> : null}</th>
          <td className="num">{scores ? formatScorePercent(locale, scores.data.percent) : null}</td>
          <td className="num">{scores ? formatScorePercent(locale, scores.technical.percent) : null}</td>
          <td className={styles.themeCell}>{theme}{sector !== theme ? <span className={styles.sector}> · {sector}</span> : null}</td>
          <td className={styles.notesCell}>{tags.length ? <span className={styles.markers}>{tags.map((tag) => <span key={tag} className="tag">{tag}</span>)}</span> : null}</td>
        </tr>;
      })}</tbody>
    </table></div> : <p className={styles.note}>{fill(t.empty, { state })}</p>}
    <div className={styles.group} data-lens-summary={data.lens ? "on" : "off"}>
      <h3 className={styles.groupTitle}>{t.lensTitle}</h3>
      {data.lens ? <>
        {lensSummary(locale, data.lens, top, exact).map((line) => <p key={line} className={styles.lensLine}>{line}</p>)}
        <p className={styles.note}>{fill(exact ? t.lensSourceOwner : t.lensSourcePublic, { date: formatDate(locale, data.lens.weights.asOf) })}</p>
      </> : <p className={styles.note}>{t.lensMissing}</p>}
    </div>
    {rows.length > top.length || variant === "scanner" ? <details className={styles.dropped} data-collapsed="shortlist">
      <summary>{fill(t.fullShortlist, { count: rows.length })}</summary>
      {variant === "scanner"
        ? <ShortlistView locale={locale} data={data} nested />
        : <ol className={styles.compact}>{rows.map((row) => <li key={row.ticker}>
          <span className={styles.rank}>{row.rank}.</span>
          <Link className="ticker" href={`/${locale}/company/${row.ticker}`}>{row.ticker}</Link>
          <InstrumentIdentityLine identity={data.identities?.[row.ticker]} locale={locale} compact />
          <span className="muted">{themeLabel(locale, row.theme)}</span>
          {data.scores?.[row.ticker] ? <DualScores locale={locale} scores={data.scores[row.ticker]} compact /> : null}
        </li>)}</ol>}
    </details> : null}
    {candidates.length ? <details className={styles.dropped} data-collapsed="setup">
      <summary>{fill(t.allSetup, { state, count: candidates.length })}</summary>
      <p className={styles.tickers}>{candidates.map((ticker, index) => <span key={ticker}>{index ? ", " : ""}<Link className="ticker" href={`/${locale}/company/${ticker}`}>{ticker}</Link><InstrumentIdentityLine identity={data.identities?.[ticker]} locale={locale} compact /></span>)}</p>
    </details> : null}
    {variant === "dashboard" ? <p className={styles.note}><Link href={`/${locale}/stocks#shortlist`}>{t.more}</Link></p> : null}
  </section>;
}
