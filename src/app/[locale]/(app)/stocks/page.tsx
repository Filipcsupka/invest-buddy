import { IntentLink } from "@/components/kit/intent-link";
import { requireStockData } from "@/app/[locale]/(app)/owner/data/access";
import type { Metadata } from "next";
import { withPageLog } from "@/app/page-log";
import { InstrumentIdentityLine } from "@/components/instrument-identity";
import { flags } from "@/config/flags";
import { AppPageHead, HeadDisclosure, appPageClass } from "@/components/app-page-head";
import { AreaChip, ScorePair, VerdictChip } from "@/components/kit";
import { getHeatmapMessages } from "@/i18n/heatmap-messages";
import { getScreenMessages } from "@/i18n/screen-messages";
import { PaywallSegment } from "@/components/paywall-segment";
import { TierBadge } from "@/components/tier-lock";
import { DataTable, DataTableEmpty } from "@/components/kit/data-table";
import { IconHeld, IconLock } from "@/components/kit/kit-icons";
import { ScannerBento } from "@/components/scanner-bento";
import { kitState } from "@/components/kit/types";
import { getViewer } from "@/viewer/get-viewer";
import type { Viewer } from "@/viewer/viewer";
import { getTierMessages } from "@/i18n/tier-messages";
import { getTierListsMessages } from "@/i18n/tier-lists-messages";
import { toRankRow, toRow } from "@/components/view-model";
import { DataStatus } from "@/components/data-status";
import { currentSignals } from "@/data/held-signals";
import { brokerSymbolsForOwner, latestPortfolio, latestScores } from "@/data/store";
import { publicHorizons } from "@/data/public-horizons";
import { profileCopy } from "@/i18n/profile-messages";
import { ruleStreaks, type RuleStreak } from "@/db/rules-streak";
import { fill, getMessages, intlTag, type Locale } from "@/i18n";
import { pageMetadata } from "@/i18n/metadata";
import { ruleGroups } from "@/i18n/rules";
import { sectorLabel } from "@/i18n/score-text";
import { resolveLocale, type LocaleParams } from "@/app/[locale]/locale";
import { getScannerFloorMessages, hiddenText } from "@/i18n/scanner-floor-messages";
import { getNavSectionsMessages } from "@/i18n/nav-sections-messages";
import { checkLabel, decisionWords, verdictLabel, verdictText, pathLabel } from "@/i18n/ticker-decision";
import { dualWords } from "@/i18n/dual-score";
import type { TickerDecision } from "@/engine/ticker-decision";
import { latestShareCounts } from "@/data/flag-facts";
import { latestShortlist, shortlistAccess, shortlistTopN, withModelLens } from "@/data/shortlist";
import { getStocksFilterMessages } from "@/i18n/stocks-filter-messages";
import { getWatchlistMessages } from "@/i18n/watchlist-messages";
import { WatchStar } from "@/components/watchlist/watch-star";
import { WatchlistFilter } from "@/components/watchlist/watchlist-filter";
import { ShortlistLock } from "@/components/shortlist-view";
import { ShortlistTopPicks } from "@/components/shortlist-top-picks";
import { filtersHref, parseFilters, tableSorts, type Query, type ScannerFilters, type ScannerState, type TableSort } from "../scanner/filters";
import { floorMetrics, floorState, SCANNER_FLOOR } from "../scanner/floor";
import { ruleCountLabel, streakText } from "../scanner/format";
import { presetById, presets } from "../scanner/presets";
import { canUseGuideFilters, isChangePreset, limitFiltersFor } from "../scanner/access";
import styles from "../scanner/scanner.module.css";
import { StockChecks } from "./stock-checks";
import { groupState, scannerListing, scannerStates } from "./rows";

type Props = LocaleParams & { searchParams: Promise<Query> };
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
  sk: { sector: "Sektor", score: "Celkové skóre /25", sort: "Zoradiť podľa", minimum: "Od", maximum: "Do", all: "Všetky", f: "Min. F", t: "Min. T", m: "Min. M", held: "Iba v portfóliu", source: "Zdroj", guide: "Príručka", discovery: "Nové akcie zo skenera", extension: "Rozšírený výber", apply: "Použiť filtre", clear: "Zrušiť filtre", result: "Zobrazené: {count} z {total}", empty: "Filtrom nezodpovedá žiadna akcia.", sourceNote: "Nové akcie zo skenera sa zobrazia po výpočte skóre." },
} as const;

function FilterForm({ locale, filters, sectors, viewer }: { locale: Locale; filters: ScannerFilters; sectors: string[]; viewer: Viewer }) {
  const m = getMessages(locale);
  const c = copy[locale];
  const sf = getStocksFilterMessages(locale);
  const sortLabels = tableSortLabels(locale);
  const guideFilters = canUseGuideFilters(viewer);
  const advanced = [filters.source, filters.min !== null, filters.max !== null, filters.f !== null, filters.t !== null, filters.m !== null, filters.sort !== "score", filters.held].filter(Boolean).length;
  const options = (max: number) => Array.from({ length: max + 1 }, (_, n) => <option key={n} value={n}>{n}</option>);
  return <form action={`/${locale}/stocks`} method="get" className={styles.filters} aria-label={m.scanner.filterLabel}>
    {filters.preset && <input type="hidden" name="preset" value={filters.preset} />}
    {!filters.floor && <input type="hidden" name="floor" value="off" />}
    <label>{m.scanner.searchLabel}<input type="search" name="q" defaultValue={filters.q} placeholder={m.scanner.searchPlaceholder} maxLength={80} /></label>
    <label>{m.scanner.filterLabel}<select name="state" defaultValue={filters.state}><option value="">{m.scanner.allStates}</option>{scannerStates.map((state) => <option key={state} value={state}>{state === "drawdown" ? `${verdictLabel(locale, "buy", flags().ADVICE_OUTPUT)} · ${pathLabel(locale, "drawdown")}` : state === "setup" ? `${verdictLabel(locale, "buy", flags().ADVICE_OUTPUT)} · ${pathLabel(locale, "trend")}` : state === "wait" ? verdictLabel(locale, "hold", flags().ADVICE_OUTPUT) : state === "broken" ? verdictLabel(locale, "thesis-broken", flags().ADVICE_OUTPUT) : state === "watch" ? verdictLabel(locale, "watch", flags().ADVICE_OUTPUT) : verdictLabel(locale, "insufficient", flags().ADVICE_OUTPUT)}</option>)}</select></label>
    <label>{c.sector}<select name="sector" defaultValue={filters.sector}><option value="">{c.all}</option>{sectors.map((sector) => <option key={sector} value={sector}>{sectorLabel(locale, sector)}</option>)}</select></label>
    <details className={styles.more} open={advanced > 0}><summary>{advanced ? fill(sf.moreActive, { n: advanced }) : sf.more}</summary><PaywallSegment id="scanner-filters-advanced" viewer={viewer} locale={locale}><div className={styles.advanced}>
    <label>{c.source}<select name="source" defaultValue={filters.source}><option value="">{c.all}</option><option value="guide">{c.guide}</option><option value="discovery">{c.discovery}</option><option value="sample extension">{c.extension}</option></select></label>
    {guideFilters && <>
      <fieldset className={styles.range}><legend>{c.score}</legend><label>{c.minimum}<select name="min" defaultValue={filters.min ?? ""}><option value="">{c.all}</option>{options(25)}</select></label><label>{c.maximum}<select name="max" defaultValue={filters.max ?? ""}><option value="">{c.all}</option>{options(25)}</select></label></fieldset>
      {([["f", c.f, 10], ["t", c.t, 10], ["m", c.m, 5]] as const).map(([key, label, max]) => <label key={key}>{label}<select name={key} defaultValue={filters[key] ?? ""}><option value="">{c.all}</option>{options(max)}</select></label>)}
    </>}
    <label>{c.sort}<select name="sort" defaultValue={filters.sort === "state" ? "score" : filters.sort}>
      <option value="score">{sf.defaultSort}</option><option value="ticker">{m.table.ticker}</option><option value="sector">{m.table.sector}</option>
      {tableSorts.map((sort) => <option key={sort} value={sort}>{sortLabels[sort]}</option>)}
      {guideFilters && <><option value="f">{m.groups.fundamentals}</option><option value="t">{m.groups.technical}</option><option value="m">{m.groups.macro}</option></>}
    </select></label>
    <label className={styles.check}><input type="checkbox" name="held" value="yes" defaultChecked={filters.held} />{c.held}</label>
    </div></PaywallSegment></details>
    <div className={styles.actions}><button className="button" type="submit">{c.apply}</button><IntentLink className="button secondary" href={`/${locale}/stocks`}>{c.clear}</IntentLink></div>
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
      return <li key={preset.id}><IntentLink className={styles.preset} href={href(preset.id)} aria-current={filters.preset === preset.id ? "true" : undefined} title={text.note}>
        <span className={styles.presetName}><span className={styles.presetText}>{text.name}</span>{isChangePreset(preset.id) && viewer.tier === "admin" ? <TierBadge segmentId="scanner-streak" label={getTierMessages(locale).badge} title={getTierMessages(locale).badgeHint} /> : null}</span><span className={styles.presetMeta}>{fill(s.presetMeta, { rules, count: counts[preset.id] ?? 0, total })}</span></IntentLink></li>;
    })}</ul>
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

function tableSortLabels(locale: Locale): Record<TableSort, string> {
  const words = dualWords(locale);
  return { data: words.data, technical: words.technical, coverage: words.coverage, verdict: getStocksFilterMessages(locale).verdict };
}

function DecisionChecks({ locale, decision }: { locale: Locale; decision: TickerDecision }) {
  const words = decisionWords(locale);
  const first = decision.path ?? "trend";
  const second = first === "trend" ? "drawdown" : "trend";
  const shown = new Set(decision[first].checks.map(({ id }) => id));
  const paths = ([first, second] as const).map((path) => ({
    label: pathLabel(locale, path),
    checks: decision[path].checks
      .filter(({ id }) => path === first || !shown.has(id))
      .map(({ id, state }) => `${words.checks[id as keyof typeof words.checks] ?? id} · ${checkLabel(locale, state)}`),
  }));
  return <StockChecks
    title={words.showAllChecks}
    label={fill(getStocksFilterMessages(locale).checks, { ticker: decision.ticker })}
    paths={paths}
  />;
}

async function Scanner({ params, searchParams }: Props) {
  await requireStockData();
  const locale = await resolveLocale(params);
  const viewer = await getViewer();
  const m = getMessages(locale);
  const c = copy[locale];
  const query = await searchParams;
  const filters = limitFiltersFor(viewer, parseFilters(query));
  const guideFilters = canUseGuideFilters(viewer);
  const access = shortlistAccess(viewer);
  // A free viewer gets no streak data, neither in the column nor in the change presets.
  const [data, portfolio, streaks, horizons, shortlist] = await Promise.all([latestScores(), latestPortfolio(), viewer.tier === "free" ? Promise.resolve<Record<string, RuleStreak>>({}) : ruleStreaks(), publicHorizons(), access === "full" ? latestShortlist().then((list) => list && withModelLens(list, viewer)) : null]);
  const held = new Set(portfolio?.weights.filter((row) => row.weightPercent > 0).map((row) => row.symbol.toUpperCase()) ?? []);
  const tickers = data.rows.map((row) => row.instrument.ticker);
  const [brokerSymbols, signals, shares] = await Promise.all([viewer.owner ? brokerSymbolsForOwner() : Promise.resolve<Record<string, string>>({}), currentSignals(data.lastUpdated ?? data.rows[0]?.result.asOf ?? "", tickers, [...held]), latestShareCounts(tickers)]);
  const signalBySymbol = new Map(signals.map((signal) => [signal.symbol, signal]));
  const screenRow = (row: (typeof data.rows)[number]) => {
    const brokerSymbol = held.has(row.instrument.ticker) ? brokerSymbols[row.instrument.ticker] : undefined;
    const instrument = brokerSymbol && row.instrument.identity ? { ...row.instrument, identity: { ...row.instrument.identity, brokerSymbol } } : row.instrument;
    return toRow(locale, { ...row, instrument }, signalBySymbol.get(row.instrument.ticker), held.has(row.instrument.ticker));
  };
  const rankRow = (row: (typeof data.rows)[number]) => toRankRow(locale, row, signalBySymbol.get(row.instrument.ticker), held.has(row.instrument.ticker));
  const sectors = [...new Set(data.rows.map((row) => row.instrument.sector))].sort((a, b) => a.localeCompare(b, locale));
  const floorData = Object.fromEntries(data.rows.map((row) => [row.instrument.ticker, floorMetrics(row.result.inputs?.bars ?? [], shares[row.instrument.ticker])]));
  const fl = getScannerFloorMessages(locale);
  const million = (usd: number) => fl.millions.replace("{n}", new Intl.NumberFormat(intlTag[locale]).format(usd / 1_000_000));
  const { unflooredCount, stateBaseCount, visible, pages, page, start, pageRows, presetCounts, stateCounts } = scannerListing({ rows: data.rows, filters, query, held, locale, streaks, floorData, horizons, rankRow, screenRow, signalScores: (row) => signalBySymbol.get(row.instrument.ticker)?.scores });
  const s = m.scanner;
  const sc = getScreenMessages(locale);
  const sf = getStocksFilterMessages(locale);
  const watch = getWatchlistMessages(locale);
  const h = getHeatmapMessages(locale);
  const stateLabels = Object.fromEntries(scannerStates.map((state) => [state, state === "drawdown" ? `${verdictLabel(locale, "buy", flags().ADVICE_OUTPUT)} · ${pathLabel(locale, "drawdown")}` : state === "setup" ? `${verdictLabel(locale, "buy", flags().ADVICE_OUTPUT)} · ${pathLabel(locale, "trend")}` : state === "wait" ? verdictLabel(locale, "hold", flags().ADVICE_OUTPUT) : state === "broken" ? verdictLabel(locale, "thesis-broken", flags().ADVICE_OUTPUT) : state === "watch" ? verdictLabel(locale, "watch", flags().ADVICE_OUTPUT) : verdictLabel(locale, "insufficient", flags().ADVICE_OUTPUT)])) as Record<ScannerState, string>;
  const sortLabels = tableSortLabels(locale);
  const adviceOutput = flags().ADVICE_OUTPUT;
  function sortHeading(sort: TableSort) {
    const active = filters.sort === sort;
    const ascending = active && !filters.ascending;
    const label = sortLabels[sort];
    return <th key={sort} id={`scanner-sort-${sort}`} scope="col" aria-sort={active ? filters.ascending ? "ascending" : "descending" : undefined}>
      {viewer.tier === "free" ? label : <IntentLink className={styles.sort} href={`${filtersHref(locale, { ...filters, sort, ascending }, filters.floor)}#scanner-results`}>
        {label} <span aria-hidden="true">{active ? filters.ascending ? "↑" : "↓" : "↕"}</span>
      </IntentLink>}
    </th>;
  }
  return <div className={appPageClass}>
    <AppPageHead area={<AreaChip locale={locale} area="stocks" />} title={getNavSectionsMessages(locale).stocksTitle} sample={data.sample} sampleText={m.common.sample} lede={m.meta.scannerDescription}
      meta={<DataStatus locale={locale} lastUpdated={data.lastUpdated} stale={data.stale} />}
      actions={<><IntentLink className="button secondary" href={`/${locale}/heatmap`}>{h.navLabel}</IntentLink><IntentLink className="button secondary" href={`/${locale}/methodology`}>{m.nav.methodology}</IntentLink></>} />
    <HeadDisclosure text={m.common.operatorDisclosure} />
    <div className={styles.results}>
    <FilterForm locale={locale} filters={filters} sectors={sectors} viewer={viewer} />
    <div className={styles.toolbar}>
      <p className={styles.summary} aria-live="polite">{fill(filters.floor ? fl.result : fl.resultOff, { count: visible.length, total: data.rows.length })}{" "}
        <IntentLink className={styles.floorLink} href={filtersHref(locale, filters, !filters.floor)}>{filters.floor ? fl.remove : fl.apply}</IntentLink></p>
      {filters.preset && <p className={styles.activePreset}>{fill(s.presetActive, { name: s.presets[filters.preset].name })} <IntentLink href={`/${locale}/stocks`}>{s.presetClear}</IntentLink></p>}
      <WatchlistFilter locale={locale} listId="scanner-results" tickers={pageRows.map((row) => row.ticker)} labels={{ filter: sf.watchlist, empty: sf.watchlistEmpty, storage: watch.storage, saved: watch.saved }} />
    </div>
    <PaywallSegment id="scanner-rows-full" viewer={viewer} locale={locale}><section id="scanner-results" className={styles.listing} aria-label={m.scanner.title}>
      <DataTable label={m.scanner.title} density="compact" bounded={false} scrollable={false} describedBy="scanner-disclaimer" className={styles.listingTable}>
        <caption className="visually-hidden">{m.scanner.title}</caption>
        <colgroup><col className={styles.companyCol} /><col className={styles.sectorCol} /><col span={2} className={styles.scoreCol} /><col className={styles.coverageCol} /><col />{guideFilters && <col className={styles.rulesCol} />}</colgroup>
        <thead><tr>
          <th scope="col" className={styles.staticHeading}>{sc.rankShort} · {m.table.ticker}</th>
          <th scope="col" className={styles.staticHeading}>{m.table.sector}</th>
          {tableSorts.map(sortHeading)}
          {guideFilters && <th scope="col" className={`num ${styles.staticHeading}`}>{locale === "sk" ? "Základné pravidlá · údaje" : "Core rules · data"}</th>}
        </tr></thead>
        <tbody>{pageRows.length ? pageRows.map((row, index) => {
          const label = row.decision ? verdictText(locale, row.decision, row.noSignal, adviceOutput) : row.stateLabel;
          const stateText = row.decision?.path ? `${label} · ${pathLabel(locale, row.decision.path)}` : label;
          const rank = start + index + 1;
          return <tr key={row.ticker} data-state={groupState(row)} data-ticker={row.ticker}>
            <th scope="row" className={`col-company ${styles.company}`}>
              <span className={styles.rank} aria-label={`${sc.rank} ${rank}`}>{rank}</span>
              <span className={styles.who}>
                <span className="kit-company-id">
                  <IntentLink className="ticker kit-company-ticker" href={`/${locale}/company/${row.ticker}`}>{row.ticker}</IntentLink>
                  {row.name && row.name !== row.ticker ? <span className="kit-company-name">{row.name}</span> : null}
                </span>
                {row.collectOnly ? <span className="tag">{m.common.extended}</span> : null}
                {floorState(floorData[row.ticker]) === "unknown" ? <span className="tag" title={fl.noDataNote}>{fl.noData}</span> : null}
                <InstrumentIdentityLine identity={row.identity} locale={locale} compact />
              </span>
              <WatchStar ticker={row.ticker} labels={watch} />
            </th>
            <td className={`col-sector muted ${styles.sector}`}>{row.sector}</td>
            <td className={styles.score} colSpan={3} headers="scanner-sort-data scanner-sort-technical scanner-sort-coverage">
              {row.scores ? <ScorePair locale={locale} scores={row.scores} coverage="text" /> : m.common.noScore}
            </td>
            <td className={styles.verdict}>
              <VerdictChip verdict={row.decision?.verdict ?? kitState(row.state, Boolean(row.pullbackLabel))} label={stateText} size="sm" describedBy="scanner-disclaimer" />
              {held.has(row.ticker) && <span className="kit-flag" title={m.portfolio.held}><IconHeld /><span className="tag">{m.portfolio.held}</span></span>}
              {row.decision && <DecisionChecks locale={locale} decision={row.decision} />}
            </td>
            {guideFilters && <td className={`num ${styles.rules}`}>
              <span className={styles.mobileLabel}>{locale === "sk" ? "Základné pravidlá · údaje" : "Core rules · data"}</span>
              {row.decision ? `${row.decision.coreMet}/${row.decision.score.coreTotal} · ${row.decision.score.coreKnown}/${row.decision.score.coreTotal}` : rulesMetCell(locale, row.matched, streaks[row.ticker])}
            </td>}
          </tr>;
        }) : <DataTableEmpty colSpan={guideFilters ? 7 : 6}>{filters.preset && presetById(filters.preset)?.kind === "profile" && !Object.keys(horizons).length ? profileCopy[locale].notComputed : c.empty}</DataTableEmpty>}</tbody>
      </DataTable>
    </section>{pages > 1 && <nav aria-label={s.paginationLabel} className={styles.actions}>
      {page > 1 ? <IntentLink className="button secondary" href={`${pageHref(locale, filters, page - 1)}#scanner-results`}>{s.previousPage}</IntentLink> : null}
      <span>{fill(s.pageOf, { page, pages })}</span>
      {page < pages ? <IntentLink className="button secondary" href={`${pageHref(locale, filters, page + 1)}#scanner-results`}>{s.nextPage}</IntentLink> : null}
    </nav>}</PaywallSegment>
    <p className="disclaimer is-compact" id="scanner-disclaimer">{m.common.disclaimer}</p>
    <div className={styles.notes}>
      <p>{fill(filters.floor ? fl.rule : fl.ruleOff, { volume: million(SCANNER_FLOOR.minAvgDollarVolumeUsd), days: SCANNER_FLOOR.days, cap: million(SCANNER_FLOOR.minMarketCapUsd) })}{filters.floor ? ` ${hiddenText(locale, unflooredCount - visible.length)}` : ""}</p>
      <p>{c.sourceNote}</p>
      <PaywallSegment id="scanner-streak" viewer={viewer} locale={locale}><p>{getTierListsMessages(locale).streakNote}</p></PaywallSegment>
    </div>
    <ScannerBento locale={locale} counts={stateCounts} total={stateBaseCount} labels={stateLabels}
      href={(state) => filtersHref(locale, { ...filters, state }, filters.floor)} />
    {access === "locked" ? <ShortlistLock locale={locale} /> : shortlist ? <ShortlistTopPicks locale={locale} data={{ ...shortlist, identities: Object.fromEntries(Object.entries(shortlist.identities ?? {}).map(([ticker, identity]) => [ticker, held.has(ticker) && brokerSymbols[ticker] ? { ...identity, brokerSymbol: brokerSymbols[ticker] } : identity])) }} limit={shortlistTopN()} variant="scanner" /> : null}
    <PresetBar locale={locale} filters={filters} counts={presetCounts} total={data.rows.length} viewer={viewer} />
    </div>
  </div>;
}

export default withPageLog("/stocks", Scanner);
