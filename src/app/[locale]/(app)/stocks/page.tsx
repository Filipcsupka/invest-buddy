import Link from "next/link";
import { requireStockData } from "@/app/[locale]/(app)/owner/data/access";
import type { Metadata } from "next";
import { withPageLog } from "@/app/page-log";
import { InstrumentIdentityLine } from "@/components/instrument-identity";
import { flags } from "@/config/flags";
import { AppPageHead, HeadDisclosure, appPageClass } from "@/components/app-page-head";
import { AreaChip } from "@/components/kit";
import { getHeatmapMessages } from "@/i18n/heatmap-messages";
import { getScreenMessages } from "@/i18n/screen-messages";
import { PaywallSegment } from "@/components/paywall-segment";
import { TierBadge } from "@/components/tier-lock";
import { DataTable, DataTableEmpty } from "@/components/kit/data-table";
import { IconLock } from "@/components/kit/kit-icons";
import { ScoreBar } from "@/components/kit/score";
import { StateChip } from "@/components/kit/state-chip";
import { ScannerBento } from "@/components/scanner-bento";
import { kitState } from "@/components/kit/types";
import { getViewer } from "@/viewer/get-viewer";
import type { Viewer } from "@/viewer/viewer";
import { getTierMessages } from "@/i18n/tier-messages";
import { getTierListsMessages } from "@/i18n/tier-lists-messages";
import { toRow, byScore, type ScreenRow } from "@/components/view-model";
import { DataStatus } from "@/components/data-status";
import { currentSignals } from "@/data/held-signals";
import { brokerSymbolsForOwner, latestPortfolio, latestScores } from "@/data/store";
import { publicHorizons } from "@/data/public-horizons";
import { profileCopy } from "@/i18n/profile-messages";
import { ruleStreaks, type RuleStreak } from "@/db/rules-streak";
import { fill, getMessages, intlTag, type Locale } from "@/i18n";
import { pageMetadata } from "@/i18n/metadata";
import { ruleGroups, stateOrder } from "@/i18n/rules";
import { sectorLabel } from "@/i18n/score-text";
import { resolveLocale, type LocaleParams } from "@/app/[locale]/locale";
import { getScannerFloorMessages, hiddenText } from "@/i18n/scanner-floor-messages";
import { getNavSectionsMessages } from "@/i18n/nav-sections-messages";
import { verdictLabel, pathLabel } from "@/i18n/ticker-decision";
import { getScannerBentoMessages } from "@/i18n/scanner-bento-messages";
import { latestShareCounts } from "@/data/flag-facts";
import { latestShortlist, shortlistAccess, shortlistTopN, withModelLens } from "@/data/shortlist";
import { ShortlistLock } from "@/components/shortlist-view";
import { ShortlistTopPicks } from "@/components/shortlist-top-picks";
import { filterScores, filtersHref, parseFilters, type Query, type ScannerFilters, type ScannerState } from "../scanner/filters";
import { floorMetrics, floorState, SCANNER_FLOOR } from "../scanner/floor";
import { ruleCountLabel, streakText } from "../scanner/format";
import { matchesPreset, presetById, presets } from "../scanner/presets";
import { isChangePreset, limitFiltersFor } from "../scanner/access";
import { ScannerGroup } from "../scanner/group";
import styles from "../scanner/scanner.module.css";

export const dynamic = "force-dynamic";
type Props = LocaleParams & { searchParams: Promise<Query> };
const PAGE_SIZE = 20;
const scannerStates: ScannerState[] = ["setup", "drawdown", "watch", "wait", "broken", "insufficient"];
const groupState = (row: ScreenRow): ScannerState => row.drawdownEntry ? "drawdown" : row.state;

function requestedPage(value: Query["page"]): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d*$/.test(raw)) return 1;
  const page = Number(raw);
  return Number.isSafeInteger(page) ? page : 1;
}

function pageHref(locale: Locale, filters: ScannerFilters, page: number): string {
  const href = filtersHref(locale, filters, filters.floor);
  if (page === 1) return href;
  return `${href}${href.includes("?") ? "&" : "?"}page=${page}`;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const m = getMessages(locale);
  const metadata = pageMetadata(locale, "/stocks", getNavSectionsMessages(locale).stocksTitle, m.meta.scannerDescription);
  const query = await searchParams;
  if (Object.keys(query).length) metadata.robots = { index: false, follow: true };
  return metadata;
}

const copy = {
  en: { sector: "Sector", score: "Guide score /25", sort: "Sort by", minimum: "From", maximum: "To", all: "Any", f: "Min F", t: "Min T", m: "Min M", held: "Held only", source: "Source", guide: "Guide", discovery: "Discovery", extension: "Extension", apply: "Apply filters", clear: "Clear filters", result: "{count} of {total} tickers", empty: "No tickers match these filters.", sourceNote: "Discovery candidates appear after they have a stored score." },
  sk: { sector: "Sektor", score: "Skóre príručky /25", sort: "Zoradiť podľa", minimum: "Od", maximum: "Do", all: "Všetky", f: "Min F", t: "Min T", m: "Min M", held: "Len držané", source: "Zdroj", guide: "Príručka", discovery: "Objavené", extension: "Rozšírenie", apply: "Použiť filtre", clear: "Zrušiť filtre", result: "{count} z {total} tickerov", empty: "Žiadny ticker nezodpovedá filtrom.", sourceNote: "Objavené spoločnosti sa zobrazia po uložení skóre." },
} as const;

function FilterForm({ locale, filters, sectors, viewer }: { locale: Locale; filters: ScannerFilters; sectors: string[]; viewer: Viewer }) {
  const m = getMessages(locale);
  const c = copy[locale];
  const sc = getScreenMessages(locale);
  const options = (max: number) => Array.from({ length: max + 1 }, (_, n) => <option key={n} value={n}>{n}</option>);
  return <form action={`/${locale}/stocks`} method="get" className={styles.filters} aria-label={m.scanner.filterLabel}>
    <h2 className={styles.railTitle}>{sc.filters}</h2>
    {filters.preset && <input type="hidden" name="preset" value={filters.preset} />}
    {!filters.floor && <input type="hidden" name="floor" value="off" />}
    <label>{m.scanner.searchLabel}<input type="search" name="q" defaultValue={filters.q} placeholder={m.scanner.searchPlaceholder} maxLength={80} /></label>
    <label>{m.scanner.filterLabel}<select name="state" defaultValue={filters.state}><option value="">{m.scanner.allStates}</option>{scannerStates.map((state) => <option key={state} value={state}>{state === "drawdown" ? `${verdictLabel(locale, "buy", flags().ADVICE_OUTPUT)} · ${pathLabel(locale, "drawdown")}` : state === "setup" ? `${verdictLabel(locale, "buy", flags().ADVICE_OUTPUT)} · ${pathLabel(locale, "trend")}` : state === "wait" ? verdictLabel(locale, "hold", flags().ADVICE_OUTPUT) : state === "broken" ? verdictLabel(locale, "thesis-broken", flags().ADVICE_OUTPUT) : state === "watch" ? verdictLabel(locale, "watch", flags().ADVICE_OUTPUT) : verdictLabel(locale, "insufficient", flags().ADVICE_OUTPUT)}</option>)}</select></label>
    <label>{c.sector}<select name="sector" defaultValue={filters.sector}><option value="">{c.all}</option>{sectors.map((sector) => <option key={sector} value={sector}>{sectorLabel(locale, sector)}</option>)}</select></label>
    <PaywallSegment id="scanner-filters-advanced" viewer={viewer} locale={locale}><div className={styles.advanced}>
    <label>{c.source}<select name="source" defaultValue={filters.source}><option value="">{c.all}</option><option value="guide">{c.guide}</option><option value="discovery">{c.discovery}</option><option value="sample extension">{c.extension}</option></select></label>
    <fieldset className={styles.range}><legend>{c.score}</legend><label>{c.minimum}<select name="min" defaultValue={filters.min ?? ""}><option value="">{c.all}</option>{options(25)}</select></label><label>{c.maximum}<select name="max" defaultValue={filters.max ?? ""}><option value="">{c.all}</option>{options(25)}</select></label></fieldset>
    {([["f", c.f, 10], ["t", c.t, 10], ["m", c.m, 5]] as const).map(([key, label, max]) => <label key={key}>{label}<select name={key} defaultValue={filters[key] ?? ""}><option value="">{c.all}</option>{options(max)}</select></label>)}
    <label>{c.sort}<select name="sort" defaultValue={filters.sort}><option value="score">{m.table.score}</option><option value="ticker">{m.table.ticker}</option><option value="sector">{m.table.sector}</option><option value="f">{m.groups.fundamentals}</option><option value="t">{m.groups.technical}</option><option value="m">{m.groups.macro}</option><option value="state">{m.table.state}</option></select></label>
    <label className={styles.check}><input type="checkbox" name="held" value="yes" defaultChecked={filters.held} />{c.held}</label>
    </div></PaywallSegment>
    <div className={styles.actions}><button className="button" type="submit">{c.apply}</button><Link className="button secondary" href={`/${locale}/stocks`}>{c.clear}</Link></div>
  </form>;
}

const ruleTotal = ruleGroups.reduce((sum, group) => sum + group.rules.length, 0);

function PresetBar({ locale, filters, counts, total, viewer }: { locale: Locale; filters: ScannerFilters; counts: Record<string, number>; total: number; viewer: Viewer }) {
  const m = getMessages(locale);
  const s = m.scanner;
  const href = (id: string) => `/${locale}/stocks${id ? `?preset=${id}` : ""}`;
  return <nav className={styles.presets} aria-label={s.presetsLabel}>
    <div className={styles.presetsHead}><h2 className={styles.presetsTitle}>{s.presetsLabel}</h2><p className={styles.presetsNote}>{s.presetsNote}</p></div>
    <ul className={styles.presetList}>{presets.map((preset) => {
      const text = s.presets[preset.id];
      if (isChangePreset(preset.id) && viewer.tier === "free") {
        const lock = getTierListsMessages(locale).changePresetLock;
        return <li key={preset.id}><span className={styles.preset} aria-disabled="true"><span className={styles.presetName}><span className={styles.presetText}>{text.name}</span></span><span className={styles.presetMeta}><IconLock />{lock}</span></span></li>;
      }
      const rules = preset.kind === "profile" ? profileCopy[locale].profile : preset.kind === "rules" ? ruleCountLabel(locale, preset.rules.length) : fill(s.presetAny, { count: preset.rules.length });
      return <li key={preset.id}><Link className={styles.preset} href={href(preset.id)} aria-current={filters.preset === preset.id ? "true" : undefined} title={text.note}>
        <span className={styles.presetName}><span className={styles.presetText}>{text.name}</span>{isChangePreset(preset.id) && viewer.tier === "admin" ? <TierBadge segmentId="scanner-streak" label={getTierMessages(locale).badge} title={getTierMessages(locale).badgeHint} /> : null}</span><span className={styles.presetMeta}>{fill(s.presetMeta, { rules, count: counts[preset.id] ?? 0, total })}</span></Link></li>;
    })}</ul>
    {filters.preset && <p className="small">{fill(s.presetActive, { name: s.presets[filters.preset].name })} <Link href={`/${locale}/stocks`}>{s.presetClear}</Link></p>}
  </nav>;
}

function rulesMetCell(locale: Locale, matched: string[] | null, streak: RuleStreak | undefined) {
  const s = getMessages(locale).scanner;
  if (!matched) return "–";
  return <><span>{fill(s.rulesMetOf, { met: matched.length, total: ruleTotal })}</span>
    {streak && <span className={styles.streak}>{streakText(locale, streak)}</span>}
    {streak?.gained.length ? <span className={styles.streak}>{fill(s.streakGained, { count: streak.gained.length })}</span> : null}
    {streak?.lost.length ? <span className={styles.streak}>{fill(s.streakLost, { count: streak.lost.length })}</span> : null}</>;
}

async function Scanner({ params, searchParams }: Props) {
  await requireStockData();
  const locale = await resolveLocale(params);
  const viewer = await getViewer();
  const m = getMessages(locale);
  const c = copy[locale];
  const query = await searchParams;
  const filters = limitFiltersFor(viewer, parseFilters(query));
  const access = shortlistAccess(viewer);
  const [data, portfolio, streakData, horizons, shortlist] = await Promise.all([latestScores(), latestPortfolio(), ruleStreaks(), publicHorizons(), access === "full" ? latestShortlist().then((list) => list && withModelLens(list, viewer)) : null]);
  // A free viewer gets no streak data, neither in the column nor in the change presets.
  const streaks = viewer.tier === "free" ? {} : streakData;
  const held = new Set(portfolio?.weights.filter((row) => row.weightPercent > 0).map((row) => row.symbol.toUpperCase()) ?? []);
  const brokerSymbols = viewer.owner ? await brokerSymbolsForOwner() : {};
  const signals = await currentSignals(data.lastUpdated ?? data.rows[0]?.result.asOf ?? "", data.rows.map((row) => row.instrument.ticker), [...held]);
  const signalBySymbol = new Map(signals.map((signal) => [signal.symbol, signal]));
  const screenRow = (row: (typeof data.rows)[number]) => {
    const brokerSymbol = held.has(row.instrument.ticker) ? brokerSymbols[row.instrument.ticker] : undefined;
    const instrument = brokerSymbol && row.instrument.identity ? { ...row.instrument, identity: { ...row.instrument.identity, brokerSymbol } } : row.instrument;
    return toRow(locale, { ...row, instrument }, signalBySymbol.get(row.instrument.ticker), held.has(row.instrument.ticker));
  };
  const sectors = [...new Set(data.rows.map((row) => row.instrument.sector))].sort((a, b) => a.localeCompare(b, locale));
  const shares = await latestShareCounts(data.rows.map((row) => row.instrument.ticker));
  const floorData = Object.fromEntries(data.rows.map((row) => [row.instrument.ticker, floorMetrics(row.result.inputs?.bars ?? [], shares[row.instrument.ticker])]));
  const fl = getScannerFloorMessages(locale);
  const million = (usd: number) => fl.millions.replace("{n}", new Intl.NumberFormat(intlTag[locale]).format(usd / 1_000_000));
  const unfloored = filterScores(data.rows, { ...filters, floor: false, state: "" }, held, locale, streaks, floorData, horizons).map(screenRow).filter((row) => !filters.state || groupState(row) === filters.state);
  const stateBase = filterScores(data.rows, { ...filters, state: "" }, held, locale, streaks, floorData, horizons);
  const visible = filterScores(data.rows, { ...filters, state: "" }, held, locale, streaks, floorData, horizons).map(screenRow).filter((row) => !filters.state || groupState(row) === filters.state).sort((a, b) => {
    if (filters.sort === "score") return byScore(a, b);
    const field = { f: "fundamentals", t: "technical", m: "macro", ticker: "ticker", sector: "sector", state: "state" } as const;
    const key = field[filters.sort];
    const first = a[key], second = b[key];
    return (typeof first === "number" && typeof second === "number" ? second - first : String(first).localeCompare(String(second), locale)) || a.ticker.localeCompare(b.ticker);
  });
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const page = Math.min(requestedPage(query.page), pages);
  const start = (page - 1) * PAGE_SIZE;
  const pageRows = visible.slice(start, start + PAGE_SIZE);
  const presetCounts = Object.fromEntries(presets.map((preset) => [preset.id, data.rows.filter(({ result }) => matchesPreset(preset, result.ruleHits, streaks[result.ticker], horizons[result.ticker])).length]));
  const s = m.scanner;
  const sc = getScreenMessages(locale);
  const h = getHeatmapMessages(locale);
  const bento = getScannerBentoMessages(locale);
  const stateLabels = Object.fromEntries(scannerStates.map((state) => [state, state === "drawdown" ? `${verdictLabel(locale, "buy", flags().ADVICE_OUTPUT)} · ${pathLabel(locale, "drawdown")}` : state === "setup" ? `${verdictLabel(locale, "buy", flags().ADVICE_OUTPUT)} · ${pathLabel(locale, "trend")}` : state === "wait" ? verdictLabel(locale, "hold", flags().ADVICE_OUTPUT) : state === "broken" ? verdictLabel(locale, "thesis-broken", flags().ADVICE_OUTPUT) : state === "watch" ? verdictLabel(locale, "watch", flags().ADVICE_OUTPUT) : verdictLabel(locale, "insufficient", flags().ADVICE_OUTPUT)])) as Record<ScannerState, string>;
  const stateRows = stateBase.map(screenRow);
  const stateCounts = Object.fromEntries(scannerStates.map((state) => [state, stateRows.filter((row) => groupState(row) === state).length])) as Record<ScannerState, number>;
  const nonEmptyStates = scannerStates.filter((state) => pageRows.some((row) => groupState(row) === state));
  const shownStates = filters.state ? [filters.state] : nonEmptyStates.length ? nonEmptyStates : [stateOrder[0]];
  const firstNonEmpty = shownStates.find((state) => pageRows.some((row) => groupState(row) === state));
  return <div className={appPageClass}>
    <AppPageHead area={<AreaChip locale={locale} area="stocks" />} title={getNavSectionsMessages(locale).stocksTitle} sample={data.sample} sampleText={m.common.sample} lede={m.meta.scannerDescription}
      meta={<DataStatus locale={locale} lastUpdated={data.lastUpdated} stale={data.stale} />}
      actions={<><Link className="button secondary" href={`/${locale}/heatmap`}>{h.navLabel}</Link><Link className="button secondary" href={`/${locale}/methodology`}>{m.nav.methodology}</Link></>} />
    <HeadDisclosure text={m.common.operatorDisclosure} />
    {access === "locked" ? <ShortlistLock locale={locale} /> : shortlist ? <ShortlistTopPicks locale={locale} data={{ ...shortlist, identities: Object.fromEntries(Object.entries(shortlist.identities ?? {}).map(([ticker, identity]) => [ticker, held.has(ticker) && brokerSymbols[ticker] ? { ...identity, brokerSymbol: brokerSymbols[ticker] } : identity])) }} limit={shortlistTopN()} variant="scanner" /> : null}
    <ScannerBento locale={locale} counts={stateCounts} total={stateBase.length} labels={stateLabels}
      href={(state) => `${filtersHref(locale, { ...filters, state }, filters.floor)}#scanner-group-${state}`} />
    <PresetBar locale={locale} filters={filters} counts={presetCounts} total={data.rows.length} viewer={viewer} />
    <div className={styles.wrap}><div className={styles.layout}>
    <aside className={styles.rail} aria-label={sc.filters}><FilterForm locale={locale} filters={filters} sectors={sectors} viewer={viewer} /></aside>
    <div className={styles.results}>
    <div className={styles.toolbar}>
      <p className={styles.summary} aria-live="polite">{fill(filters.floor ? fl.result : fl.resultOff, { count: visible.length, total: data.rows.length })}{" "}
        <Link className={styles.floorLink} href={filtersHref(locale, filters, !filters.floor)}>{filters.floor ? fl.remove : fl.apply}</Link></p>
      <div className={styles.notes}>
        <p>{fill(filters.floor ? fl.rule : fl.ruleOff, { volume: million(SCANNER_FLOOR.minAvgDollarVolumeUsd), days: SCANNER_FLOOR.days, cap: million(SCANNER_FLOOR.minMarketCapUsd) })}{filters.floor ? ` ${hiddenText(locale, unfloored.length - visible.length)}` : ""}</p>
        <p>{c.sourceNote}</p>
        <PaywallSegment id="scanner-streak" viewer={viewer} locale={locale}><p>{getTierListsMessages(locale).streakNote}</p></PaywallSegment>
      </div>
    </div>
    <PaywallSegment id="scanner-rows-full" viewer={viewer} locale={locale}><section id="scanner-results" className={styles.groups} aria-label={m.scanner.title}>
      {shownStates.map((state) => {
        const groupRows = pageRows.filter((row) => groupState(row) === state);
        const groupOffset = visible.slice(0, start).filter((row) => groupState(row) === state).length;
        return <ScannerGroup key={state} state={state} label={stateLabels[state]} count={stateCounts[state]} range={bento[state]} first={state === firstNonEmpty} selected={filters.state === state}>
          <DataTable label={`${stateLabels[state]} · ${m.scanner.title}`} density="compact" describedBy="scanner-disclaimer" stickyFirst className={styles.groupTable}>
        <caption className="visually-hidden">{stateLabels[state]}</caption>
        <colgroup><col className={styles.companyCol} /><col className={styles.sectorCol} /><col className={styles.scoreCol} /><col className={styles.rulesCol} /><col className={styles.stateCol} /></colgroup>
        <thead><tr><th scope="col">{sc.rankShort} · {m.table.ticker}</th><th scope="col" className={`col-sector ${styles.colSector}`}>{m.table.sector}</th><th scope="col">{locale === "sk" ? "Skóre hlavných pravidiel" : "Core score"}</th><th scope="col">{locale === "sk" ? "Hlavné pravidlá · údaje" : "Core rules · data"}</th><th scope="col">{m.status.columns.status}</th></tr></thead>
        <tbody>{groupRows.length ? groupRows.map((row, index) => {
          const chipState = kitState(row.state, Boolean(row.pullbackLabel));
          const scoreState = kitState(row.decision?.score.state ?? row.state);
          const stateText = row.pullbackLabel ?? row.stateLabel;
          return <tr key={row.ticker} data-state={groupState(row)}>
            <th scope="row" className={`col-company ${styles.company}`}><span className={styles.rank} aria-label={`${sc.rank} ${groupOffset + index + 1}`}>{groupOffset + index + 1}</span><span className={styles.who}><Link className="ticker" href={`/${locale}/company/${row.ticker}`}>{row.ticker}</Link><span className="company-name">{row.name}{row.collectOnly ? <span className="tag">{m.common.extended}</span> : null}{floorState(floorData[row.ticker]) === "unknown" ? <span className="tag" title={fl.noDataNote}>{fl.noData}</span> : null}</span><InstrumentIdentityLine identity={row.identity} locale={locale} compact /></span></th>
            <td className={`col-sector muted ${styles.colSector}`}><span className={styles.mobileLabel}>{m.table.sector}</span>{row.sector}</td>
            <td className={styles.score}>
              <span className={styles.mobileLabel}>{m.table.score}</span>
              <ScoreBar size="sm" percent={row.percent} state={scoreState} stateLabel={locale === "sk" ? "Skóre hlavných pravidiel" : "Core rule score"} locale={locale} label={row.ticker} describedBy="scanner-disclaimer" />
              {row.percent === null ? null : <span className={`muted ${styles.coverage}`}>{`${locale === "sk" ? "Skóre hlavných pravidiel" : "Core score"} · ${fill(m.status.coreData, { known: row.pointsKnown, total: row.coreTotal })}`}</span>}
            </td>
            <td className="num"><span className={styles.mobileLabel}>{locale === "sk" ? "Hlavné pravidlá · údaje" : "Core rules · data"}</span>{row.decision ? `${row.decision.coreMet}/${row.decision.score.coreTotal} · ${row.decision.score.coreKnown}/${row.decision.score.coreTotal}` : rulesMetCell(locale, row.matched, streaks[row.ticker])}</td>
            <td><span className={styles.mobileLabel}>{m.status.columns.status}</span><StateChip state={chipState} label={stateText} size="sm" describedBy="scanner-disclaimer" />{held.has(row.ticker) && <span className="tag">{m.portfolio.held}</span>}</td>
          </tr>;
        }) : <DataTableEmpty colSpan={5}>{filters.preset && presetById(filters.preset)?.kind === "profile" && !Object.keys(horizons).length ? profileCopy[locale].notComputed : c.empty}</DataTableEmpty>}</tbody>
      </DataTable></ScannerGroup>;
      })}
    </section>{pages > 1 && <nav aria-label={s.paginationLabel} className={styles.actions}>
      {page > 1 ? <Link className="button secondary" href={`${pageHref(locale, filters, page - 1)}#scanner-results`}>{s.previousPage}</Link> : null}
      <span>{fill(s.pageOf, { page, pages })}</span>
      {page < pages ? <Link className="button secondary" href={`${pageHref(locale, filters, page + 1)}#scanner-results`}>{s.nextPage}</Link> : null}
    </nav>}</PaywallSegment>
    <p className="disclaimer is-compact" id="scanner-disclaimer">{m.common.disclaimer}</p>
    </div></div></div>
  </div>;
}

export default withPageLog("/stocks", Scanner);
