import { getKitMessages } from "@/i18n/kit-messages";
import { DualScores } from "@/components/dual-scores";
import { LastKnownEvidence } from "@/components/last-known-evidence";
import { currentSignals } from "@/data/held-signals";
import { tickerDecision, type TickerDecision } from "@/engine/ticker-decision";
import { DecisionPanel } from "@/components/decision-panel";
import { verdictLabel, pathLabel, decisionWords, checkLabel } from "@/i18n/ticker-decision";
import { withPageLog } from "@/app/page-log";
import { InstrumentIdentityLine } from "@/components/instrument-identity";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Chart } from "@/components/chart";
import { ResultMark, RuleRow, RuleScan, RuleTable, SectionHead, StateChip, kitState } from "@/components/kit";
import { SampleStamp } from "@/components/operator-disclosure";
import { getCompanyMessages } from "@/i18n/company-messages";
import { PaidPart } from "./paid-part";
import { TabBar } from "./tab-bar";
import "./company.css";
import { IdeaCard } from "@/components/idea-card";
import { PaywallSegment } from "@/components/paywall-segment";
import { ScoreHistory } from "@/components/score-history";
import { companyScoreHistory } from "@/data/score-history";
import { flags } from "@/config/flags";
import { getViewer, limitFor } from "@/viewer/get-viewer";
import { FlagsBlock } from "@/components/flags-block";
import { companyFlags } from "@/engine/flags";
import { storedShareCounts, storedInterestFacts } from "@/data/flag-facts";
import { IconArrowLeft, IconArrowRight } from "@/components/icons";

import { statusView } from "@/engine/status";
import { SourceList, SourceNotes } from "@/components/source-list";
import { inputSources, rulePartialEvidence, ruleSourceNotes, ruleSources, sourceSummary } from "@/components/view-model";
import { companyIdea, companyReview } from "@/data/ideas-store";
import { brokerSymbolsForOwner, instrumentForTicker, instrumentUniverse, latestPortfolio, scoreForTicker } from "@/data/store";
import { DataStatus, DataStatusBlock } from "@/components/data-status";
import { datasetFreshness } from "@/data/data-freshness-store";
import { coverageOf } from "@/data/data-freshness";
import { publicHorizons } from "@/data/public-horizons";
import { ProfileBlock } from "@/components/public-profile";
import { CatalystCalendar } from "@/components/catalyst-calendar";
import { storedMacroEvents } from "@/data/macro-calendar-store";
import { publicEarningsDate } from "@/data/catalyst-calendar-store";
import { MarketCapSection, ownerMarketCap } from "./market-cap-section";
import { requireCompanyDataAccess } from "../../owner/data/access";
export const dynamic = "force-dynamic";
import { fill, formatDate, formatNumber, formatPercent, formatPrice, getMessages, isLocale, type Locale } from "@/i18n";
import { pageMetadata } from "@/i18n/metadata";
import { TickerSeoSummary } from "@/components/ticker-seo-summary";
import { tickerSeoText } from "@/seo/ticker-text";
import { ruleGroups } from "@/i18n/rules";
import { displayScore } from "@/engine/display-score";
import { reasonsFor, rejectionChecks, ruleDetail, ruleThreshold, sectorLabel, stateKey } from "@/i18n/score-text";
import type { SignalRuleHit } from "@/engine/signals";

type Params = { params: Promise<{ locale: string; ticker: string }> };

function drawdownRowsFor(locale: Locale, hits: SignalRuleHit[], decision: TickerDecision) {
  const m = getMessages(locale);
  const d = m.status.drawdownEntry;
  const hit = (id: string) => hits.find((item) => item.id === id);
  const value = (id: string, key: string) => hit(id)?.metrics?.[key] ?? null;
  const percent = (id: string, key: string) => typeof value(id, key) === "number" ? formatPercent(locale, Number(value(id, key)) / 100, 1) : m.status.noData;
  const points = (id: string, key: string) => typeof value(id, key) === "number" ? formatNumber(locale, Number(value(id, key)), 1) : m.status.noData;
  const count = (id: string, key: string) => typeof value(id, key) === "number" ? Number(value(id, key)) : m.status.noData;
  const yesNo = (id: string, key: string) => value(id, key) === null ? m.common.unknown : value(id, key) === true ? m.common.yes : m.common.no;
  const comparison = (key: string) => value("drawdown-relative", key) === "sector" ? locale === "sk" ? "sektor" : "sector" : value("drawdown-relative", key) === "SPY" ? "SPY" : m.status.noData;
  const mark = (id: string) => hit(id)?.unknown ? "none" as const : hit(id)?.matched ? "pass" as const : "fail" as const;
  const word = (id: string) => mark(id) === "pass" ? m.common.met : mark(id) === "fail" ? m.common.notMet : m.status.noData;
  const row = (id: string, name: string, detail: string, source = id) => ({ id, name, value: detail, result: mark(source), word: word(source) });
  return [
    row("drawdown-size", d.drop, fill(d.dropValue, { drop52: percent("drawdown-size", "drop52"), drop63: percent("drawdown-size", "drop63") })),
    row("drawdown-relative", d.relative, fill(d.relativeValue, { benchmark52: comparison("benchmark52"), excess52: points("drawdown-relative", "excess52"), benchmark63: comparison("benchmark63"), excess63: points("drawdown-relative", "excess63") })),
    row("drawdown-revenue", d.revenue, yesNo("drawdown-fundamentals", "revenueKnown"), "drawdown-fundamentals"),
    row("drawdown-positives", d.positives, fill(d.positivesValue, { count: count("drawdown-fundamentals", "positives"), fields: count("drawdown-fundamentals", "confirmedFields") }), "drawdown-fundamentals"),
    row("drawdown-stabilised", d.stable, fill(d.stableValue, { higherLow: yesNo("drawdown-stabilised", "higherLow"), aboveMa20: percent("drawdown-stabilised", "aboveMa20") })),
    ...decision.drawdown.checks.filter((check) => check.id === "data-strength" || check.id === "data-coverage").map((check) => ({
      id: check.id,
      name: decisionWords(locale).checks[check.id as "data-strength" | "data-coverage"],
      value: `${check.metrics?.earned ?? check.metrics?.evidenced ?? m.status.noData}/10`,
      result: check.state === "met" ? "pass" as const : check.state === "not-met" ? "fail" as const : "none" as const,
      word: checkLabel(locale, check.state),
    })),
  ];
}

// Rendered per request (force-dynamic): the ticker universe is read from the database at run time, so nothing
// is prebuilt and unknown tickers are resolved by load() below. No generateStaticParams: it would need the
// database at build time.
export const dynamicParams = true;

async function load(params: Params["params"]) {
  const { locale, ticker } = await params;
  if (!isLocale(locale)) notFound();
  const instrument = await instrumentForTicker(ticker);
  if (!instrument) notFound();
  await requireCompanyDataAccess(instrument.ticker);
  const data = await scoreForTicker(instrument.ticker);
  return { locale: locale as Locale, instrument, result: data.rows?.result ?? null, data };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, instrument, data, result } = await load(params);
  const m = getMessages(locale);
  const portfolio = await latestPortfolio();
  const held = portfolio?.weights.some((position) => position.weightPercent > 0 && position.symbol.toUpperCase() === instrument.ticker) ?? false;
  const current = result ? (await currentSignals(result.asOf, [instrument.ticker], held ? [instrument.ticker] : []))[0] : undefined;
  const decision = tickerDecision(result, current, held);
  const seo = tickerSeoText(locale, instrument.ticker, instrument.name, result, decision);
  return pageMetadata(locale, `/company/${instrument.ticker}`, seo?.title ?? (instrument.name === instrument.ticker ? instrument.ticker : fill(m.meta.companyTitle, { ticker: instrument.ticker, name: instrument.name })), seo?.description ?? fill(data.sample ? m.meta.companyDescription : m.meta.companyDescriptionLive, { ticker: instrument.ticker }), `/${locale}/company/${instrument.ticker}/opengraph-image`);
}

async function Company({ params }: Params) {
  const { locale, instrument, result, data } = await load(params);
  const m = getMessages(locale);
  const adviceOutput = flags().ADVICE_OUTPUT;
  const common = Promise.all([latestPortfolio(), datasetFreshness(instrument.ticker)]);
  if (!result) {
    const [portfolio, freshness] = await common;
    const held = portfolio?.weights.some((position) => position.weightPercent > 0 && position.symbol.toUpperCase() === instrument.ticker) ?? false;
    const decision = { ...tickerDecision(null, null, held), ticker: instrument.ticker };
    const brokerSymbol = held && (await getViewer()).owner ? (await brokerSymbolsForOwner())[instrument.ticker] : undefined;
    const displayIdentity = instrument.identity && brokerSymbol ? { ...instrument.identity, brokerSymbol } : instrument.identity;
    return <div className="frame page company is-empty"><header className="company-head co-hero"><div className="company-id"><h1 className="title"><span className="title-ticker">{instrument.ticker}</span>{instrument.name !== instrument.ticker && <span className="title-name">{instrument.name}</span>}</h1><InstrumentIdentityLine identity={displayIdentity} locale={locale} /><p className="company-meta"><span className="company-sector">{sectorLabel(locale, instrument.sector)}</span><StateChip state={kitState("insufficient")} label={verdictLabel(locale, "insufficient", adviceOutput)} />{held && <span className="tag">{m.portfolio.held}</span>}</p><TickerSeoSummary locale={locale} ticker={instrument.ticker} name={instrument.name} result={null} decision={decision} /></div></header><DecisionPanel locale={locale} decision={decision} /><p className="disclaimer is-compact" id="score-disclaimer">{m.common.disclaimer}</p><DataStatus locale={locale} lastUpdated={data.lastUpdated} stale={data.stale} detail={freshness ? { datasets: freshness, coverage: null } : null} /></div>;
  }
  const state = stateKey(result.state);
  const scored = state !== "insufficient";
  const hits = new Map(result.ruleHits.map((hit) => [hit.id, hit]));
  const reasons = reasonsFor(locale, result);
  const matchedCount = result.ruleHits.filter((hit) => hit.matched).length;
  const f = result.inputs.fundamentals;
  const mac = result.inputs.macro;
  const yesNo = (value: boolean | null) => value === null ? m.common.unknown : value ? m.common.yes : m.common.no;
  const inputs: [string, string, string | undefined, string][] = [
    [m.company.inputs.revenueAccelerating, f.revenueAccelerating === undefined ? m.common.unknown : yesNo(f.revenueAccelerating), "revenueAccelerating", "revenueAccelerating"],
    [m.company.inputs.revenueGrowthCurrent, f.revenueGrowthCurrent === null ? m.common.unknown : formatPercent(locale, f.revenueGrowthCurrent / 100, 0), undefined, "revenueGrowthCurrent"],
    [m.company.inputs.revenueGrowthPrior, f.revenueGrowthPrior === null ? m.common.unknown : formatPercent(locale, f.revenueGrowthPrior / 100, 0), undefined, "revenueGrowthPrior"],
    [m.company.inputs.revenueDeclining, yesNo(f.revenueDeclining), "revenueDeclining", "revenueDeclining"],
    [m.company.inputs.epsBeat, yesNo(f.epsBeat), "epsBeat", "epsBeat"],
    [m.company.inputs.guidanceRaised, yesNo(f.guidanceRaised), "guidanceRaised", "guidanceRaised"],
    [m.company.inputs.earningsMissAndGuidanceCut, yesNo(f.earningsMissAndGuidanceCut), undefined, "earningsMissAndGuidanceCut"],
    [m.company.inputs.guidanceCut, yesNo(result.consensusValues?.guidanceCut ?? null), "guidanceCut", "guidanceCut"],
    [m.company.inputs.narrativeChanged, yesNo(result.consensusValues?.narrativeChanged ?? null), "narrativeChanged", "narrativeChanged"],
    [m.company.inputs.productCatalyst, yesNo(f.productCatalyst), "productCatalyst", "productCatalyst"],
    [m.company.inputs.insiderOrInstitutionalAccumulation, yesNo(f.insiderOrInstitutionalAccumulation), "insiderOrInstitutionalBuying", "insiderOrInstitutionalAccumulation"],
    [m.company.inputs.noRevenue, yesNo(f.noRevenue), undefined, "noRevenue"],
    [m.company.inputs.memePump, yesNo(f.memePump), undefined, "memePump"],
    [m.company.inputs.growthSectorRotation, yesNo(mac.growthSectorRotation), "sectorRotationIntoGrowth", "growthSectorRotation"],
    [m.company.inputs.dataTailwind, yesNo(mac.dataTailwind), "dataTailwind", "dataTailwind"],
  ];
  const view = statusView({
    state,
    points: scored ? result.total : null,
    ruleHits: result.ruleHits,
    signals: { insiderNetBuy: f.insiderOrInstitutionalAccumulation, epsBeat: f.epsBeat, guidanceRaised: f.guidanceRaised, productCatalyst: f.productCatalyst },
    adviceOutput,
  });
  const coverage = displayScore(state, result.ruleHits);
  const unknownIds = new Set<string>(view.coverage.unknownRules);
  const sources = scored ? sourceSummary(locale, result) : null;
  const today = new Date().toISOString().slice(0, 10);
  const [[portfolio, freshness], ideaRow, review, { viewer, history }, interest, shares, horizons, macroSchedule, earningsDate, marketCap, instruments, currentSignalsForTicker] = await Promise.all([
    common,
    companyIdea(instrument.ticker),
    companyReview(instrument.ticker),
    getViewer().then(async (viewer) => ({ viewer, history: await companyScoreHistory(instrument.ticker, limitFor(viewer, "scoreHistoryDays")) })),
    storedInterestFacts(instrument.ticker),
    storedShareCounts(instrument.ticker),
    publicHorizons(),
    storedMacroEvents(today),
    publicEarningsDate(instrument.ticker, today),
    ownerMarketCap(instrument.ticker),
    instrumentUniverse(),
    common.then(([portfolio]) => currentSignals(result.asOf, [instrument.ticker], portfolio?.weights.some((position) => position.weightPercent > 0 && position.symbol.toUpperCase() === instrument.ticker) ? [instrument.ticker] : [])),
  ]);
  const held = portfolio?.weights.some((position) => position.weightPercent > 0 && position.symbol.toUpperCase() === instrument.ticker) ?? false;
  const currentSignal = currentSignalsForTicker[0];
  const brokerSymbol = held && viewer.owner ? (await brokerSymbolsForOwner())[instrument.ticker] : undefined;
  const displayIdentity = instrument.identity && brokerSymbol ? { ...instrument.identity, brokerSymbol } : instrument.identity;
  const decision = tickerDecision(result, currentSignal, held);
  const stateLabel = verdictLabel(locale, decision.verdict, adviceOutput);
  const drawdownRows = currentSignal?.ruleHits?.length ? drawdownRowsFor(locale, currentSignal.ruleHits, decision) : undefined;
  // Flags read stored facts only and never feed the score. Short interest is not collected yet, so it shows no data.
  const flagResults = companyFlags({ bars: result.inputs.bars, shares, operatingIncome: interest.operatingIncome, interestExpense: interest.interestExpense, shortInterestPercent: null });
  const index = instruments.findIndex((item) => item.ticker === instrument.ticker);
  const prev = instruments[(index - 1 + instruments.length) % instruments.length];
  const next = instruments[(index + 1) % instruments.length];

  const c = getCompanyMessages(locale);
  const chip = <StateChip state={kitState(decision.verdict === "buy" ? "setup" : decision.verdict === "insufficient" ? "insufficient" : decision.verdict === "thesis-broken" ? "broken" : "watch")} label={decision.path ? `${stateLabel} · ${pathLabel(locale, decision.path)}` : stateLabel} />;
  let rowIndex = 0;

  const lastBar = result.inputs.bars.at(-1);
  const sourceLabel = instrument.source === "sample extension" ? (data.sample ? m.common.extension : m.common.universe) : instrument.source === "discovery" ? m.common.discovery : m.common.guide;
  const facts: { label: string; value: ReactNode }[] = [
    { label: m.company.sector, value: sectorLabel(locale, instrument.sector) },
    { label: m.company.source, value: sourceLabel },
    { label: m.company.session, value: <span className="num">{result.asOf ? formatDate(locale, result.asOf) : m.common.noScore}</span> },
    ...(review ? [
      { label: m.company.lastReviewed, value: <span className="num">{formatDate(locale, review.lastReviewed)}</span> },
      { label: m.company.nextReview, value: <span className="num">{formatDate(locale, review.nextDue)}</span> },
    ] : []),
  ];
  const tabs = [
    { id: "overview", label: c.tabs.overview },
    { id: "rules", label: c.tabs.rules },
    { id: "flags", label: c.tabs.flags },
    { id: "inputs", label: c.tabs.evidence },
    { id: "history", label: c.tabs.history },
  ];
  const ideaHead = <SectionHead id="idea" title={adviceOutput ? m.company.ideaTitle : m.ideas.evidence} lede={adviceOutput ? m.company.ideaNote : undefined} />;
  const historyHead = <SectionHead id="history" title={m.company.history.title} lede={m.company.history.note} />;

  return (
    <div className="frame page company">
      <nav className="crumbs" aria-label={m.nav.dashboard}>
        <Link className="arrow-link is-back" href={`/${locale}/dashboard`}>
          <IconArrowLeft />
          {m.company.back}
        </Link>
        <span className="crumbs-step">
          <Link href={`/${locale}/company/${prev.ticker}`} className="step-link" aria-label={prev.name}>
            <IconArrowLeft />
            {prev.ticker}
          </Link>
          <Link href={`/${locale}/company/${next.ticker}`} className="step-link" aria-label={next.name}>
            {next.ticker}
            <IconArrowRight />
          </Link>
        </span>
      </nav>

      <header className="company-head co-hero">
        <div className="company-id">
          <h1 className="title">
            <span className="title-ticker">{instrument.ticker}</span>
            {instrument.name !== instrument.ticker && <span className="title-name">{instrument.name}</span>}
          </h1>
          <InstrumentIdentityLine identity={displayIdentity} locale={locale} />
          <p className="company-meta">
            <span className="company-sector">{sectorLabel(locale, instrument.sector)}</span>
            {chip}
            {held && <span className="tag">{m.portfolio.held}</span>}
          </p>
          {lastBar ? (
            <p className="co-price">
              <span className="co-price-value num">{formatPrice(locale, lastBar.close)}</span>
              <span className="co-price-label">{m.chart.close}, {formatDate(locale, lastBar.date)}</span>
            </p>
          ) : null}
          <TickerSeoSummary locale={locale} ticker={instrument.ticker} name={instrument.name} result={result} decision={decision} />
        </div>
        <div className="co-hero-dial">
          <DualScores locale={locale} scores={decision.scores} drawdown={decision.path === "drawdown"} />

        </div>
        <div className="co-hero-foot">
          <DataStatus locale={locale} lastUpdated={data.lastUpdated} stale={data.stale} />
        </div>
      </header>

      <div id="overview">
        <div className="co-evidence-overview">
          <DecisionPanel locale={locale} decision={decision} drawdownRows={drawdownRows} />
          <RuleScan
            title={getKitMessages(locale).scan.title}
            rows={ruleGroups.flatMap((group) => group.rules).map((rule) => {
              const hit = hits.get(rule.id);
              const res = !hit || hit.unknown ? "none" : hit.matched ? "pass" : "fail";
              const partialEvidence = rulePartialEvidence(locale, result, rule.id);
              return { id: rule.id, name: m.status.ruleShort[rule.id] ?? rule.id, max: rule.points, result: res, word: res === "pass" ? m.common.met : res === "fail" ? m.common.notMet : partialEvidence?.label ?? m.status.noData, partialEvidence } as const;
            })}
            drawdownRows={drawdownRows}
            drawdownTitle={m.status.drawdownEntry.checksTitle}
            percent={null}
            locale={locale}
            stateLabel=""
            caption=""
            hideHeadline
            noDataLabel={m.status.noData}
            describedBy="score-disclaimer"
            state={kitState(view.display.state)}
          />
        </div>
        <LastKnownEvidence locale={locale} result={result} held={held} />
        <p className="disclaimer is-compact" id="score-disclaimer">{m.common.disclaimer}</p>
      </div>

      <section className="co-card co-chart co-chart-top" aria-labelledby="chart" data-o="2">
        <SectionHead id="chart" title={data.sample ? m.company.chartTitle : m.company.chartTitleLive} lede={data.sample ? m.company.chartNote : undefined} meta={data.sample ? <SampleStamp text={m.common.sample} /> : undefined} rule="quiet" />
        <Chart
          bars={result.inputs.bars}
          locale={locale}
          zoneTag={c.zoneTag}
          labels={{ name: instrument.ticker, aria: m.chart.label, close: m.chart.close, ma50: m.chart.ma50, ma200: m.chart.ma200, dip: m.chart.dip, last: m.chart.last }}
        />
      </section>

      <TabBar label={c.tabsLabel} tabs={tabs} />

      <div className="co-layout">

        <div className="co-main">

          <section className="co-card co-rules" aria-labelledby="rules" data-o="3">
            <SectionHead
              id="rules"
              title={m.company.rulesTitle}
              lede={scored ? c.rulesLede : m.company.insufficientNote}
              meta={scored ? <span className="num">{fill(m.company.rulesSummary, { matched: matchedCount, count: result.ruleHits.length })}</span> : undefined}
              rule="quiet"
            />
            {scored ? (
              <RuleTable locale={locale} label={fill(c.rulesTable, { ticker: instrument.ticker })} motion="view" describedBy="score-disclaimer">
                {ruleGroups.map((group) => [
                  <tr key={group.group} className="kit-rule-group">
                    <th colSpan={5} scope="colgroup">{m.groups[group.group]}</th>
                  </tr>,
                  ...group.rules.map((rule) => {
                    const hit = hits.get(rule.id);
                    const unknown = unknownIds.has(rule.id);
                    const met = !unknown && Boolean(hit?.matched);
                    const bonus = false;
                    const { notes, replacesSources } = ruleSourceNotes(locale, result, rule.id, unknown);
                    return (
                      <RuleRow
                        key={rule.id}
                        id={rule.id}
                        index={rowIndex++}
                        locale={locale}
                        name={m.rules[rule.id]}
                        needs={needsText(locale, rule.id)}
                        value={unknown || !hit ? null : ruleDetail(locale, hit, result)}
                        result={met ? "pass" : unknown ? "none" : "fail"}
                        max={rule.points}
                        detail={
                          <>
                            <span className="co-rule-kind" data-kind={bonus ? "bonus" : "core"}>{group.group === "fundamentals" ? locale === "sk" ? "Údaje o firme" : "Company data" : m.groups[group.group]}</span>
                            {unknown ? <span className="co-rule-nodata">{m.status.noData}</span> : null}
                            {hit ? <span className="rule-src">{replacesSources ? null : <SourceList locale={locale} items={ruleSources(locale, result, rule.id)} />}{replacesSources || !notes.length ? null : " "}<SourceNotes notes={notes} /></span> : null}
                          </>
                        }
                      />
                    );
                  }),
                ])}
              </RuleTable>
            ) : null}
            <p className="co-more">
              <Link className="arrow-link" href={`/${locale}/methodology`}>
                {m.company.methodLink}
                <IconArrowRight />
              </Link>
            </p>
          </section>

          <section className="co-card co-rejection" aria-labelledby="rejection" data-broken={state === "broken" ? "" : undefined} data-o="4">
            <SectionHead id="rejection" title={m.company.rejectionTitle} lede={scored ? c.rejectionLede : undefined} rule="quiet" />
            {scored ? (
              <table className="kit-rules co-checks" data-rejection-checks="" aria-label={fill(c.rejectionTable, { ticker: instrument.ticker })}>
                <thead>
                  <tr>
                    <th scope="col">{c.checkColumns.check}</th>
                    <th scope="col" className="kit-rule-needs">{c.checkColumns.triggers}</th>
                    <th scope="col">{c.checkColumns.value}</th>
                    <th scope="col">{c.checkColumns.result}</th>
                  </tr>
                </thead>
                <tbody>
                  {rejectionChecks(locale, result).map((check) => {
                    const word = check.state === "clear" ? m.company.checks.clear : check.state === "triggered" ? m.company.checks.triggered : capitalize(m.status.noData);
                    const when = stripTemplate(m.company.checks.triggersWhen, check.threshold);
                    return (
                      <tr key={check.id} className="kit-rule" data-check={check.state}>
                        <th scope="row" className="kit-rule-name">
                          <span className="kit-rule-title">{check.label}</span>
                          <span className="kit-rule-needs-inline" aria-hidden="true">{c.checkColumns.triggers}: {when}</span>
                        </th>
                        <td className="kit-rule-needs">{when}</td>
                        <td className="kit-rule-value num">{check.value}</td>
                        <td className="kit-rule-result">
                          <span className="kit-mark" data-check={check.state}>
                            <ResultMark result={check.state === "clear" ? "pass" : check.state === "triggered" ? "fail" : "none"} />
                          </span>
                          <span className="co-check-word">{word}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : reasons.length ? (
              <ul className="reason-list">
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">{m.company.rejectionNone}</p>
            )}
          </section>

          <section className="co-card co-inputs" aria-labelledby="inputs" data-o="6">
            <SectionHead id="inputs" title={m.company.inputsTitle} rule="quiet" />
            <dl className="input-list">
              {inputs.map(([label, value, field, key]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className="num">{value}{field && result.agreement?.[field] ? <small className="muted"> · {m.agreement[result.agreement[field] as keyof typeof m.agreement]}</small> : null}{field && result.expiredFields?.includes(field) ? <small className="muted"> · {m.agreement.expired}</small> : field && result.carriedFrom?.[field] ? <small className="muted"> · {fill(m.agreement.carried, { date: formatDate(locale, result.carriedFrom[field]) })}</small> : null}</dd>
                  <dd className="input-src"><SourceList locale={locale} items={inputSources(locale, result, key)} emptyNote={key === "productCatalyst"} /></dd>
                </div>
              ))}
            </dl>
          </section>

          {ideaRow ? (
            <section className="co-card co-card-paid co-idea" aria-labelledby="idea" data-o="7">
              <PaidPart id="idea-card" head={ideaHead} viewer={viewer} locale={locale} status={chip}>
                {(v) => <PaywallSegment id="idea-card" viewer={v} locale={locale}><IdeaCard idea={ideaRow.idea} locale={locale} showAmounts={false} stateLabel={stateLabel} nested held={held} drawdownEntry={ideaRow.drawdownEntry} decision={decision} identity={instrument.identity} /></PaywallSegment>}
              </PaidPart>
            </section>
          ) : (
            <section className="co-card co-idea" aria-labelledby="idea" data-o="7">
              <SectionHead id="idea" title={m.company.ideaTitle} rule="quiet" />
              <p className="muted">{m.company.noIdea}</p>
            </section>
          )}

          <section className="co-card co-card-paid co-history" aria-labelledby="history" data-o="8">
            <PaidPart id="score-history" head={historyHead} viewer={viewer} locale={locale}>
              {(v) => <PaywallSegment id="score-history" viewer={v} locale={locale}><div><ScoreHistory ticker={instrument.ticker} rows={history} locale={locale} /></div></PaywallSegment>}
            </PaidPart>
          </section>

          {marketCap ? <MarketCapSection locale={locale} ticker={instrument.ticker} series={marketCap} /> : null}
        </div>

        <div className="co-rail" role="group" aria-label={c.railLabel}>
          <section className="co-card co-keyfacts" aria-labelledby="facts" data-o="9">
            <SectionHead id="facts" title={c.factsTitle} rule="quiet" as="h2" />
            <dl className="co-facts-list">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <CatalystCalendar locale={locale} today={today} macro={macroSchedule} earnings={earningsDate} />

          {sources ? (
            <section className="co-card co-sources" aria-labelledby="sources" data-o="10">
              <SectionHead id="sources" title={c.sourcesTitle} rule="quiet" />
              <p className="source-summary">{sources}</p>
            </section>
          ) : null}
          {freshness && <DataStatusBlock locale={locale} detail={{ datasets: freshness, coverage: coverageOf(coverage.coreKnown, coverage.coreTotal, coverage.evidencedMax) }} />}

          <FlagsBlock flags={flagResults} locale={locale} m={m} />
          <ProfileBlock locale={locale} horizon={horizons[instrument.ticker]} />
        </div>
      </div>
    </div>
  );
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The text a "{text}" template wraps: "Needs: growth of 20%" becomes "Growth of 20%". */
function stripTemplate(template: string, filled: string): string {
  const [before, after = ""] = template.split("{text}");
  let text = filled;
  if (before && text.startsWith(before)) text = text.slice(before.length);
  if (after && text.endsWith(after)) text = text.slice(0, -after.length);
  return capitalize(text.trim());
}

/** The rule threshold for the Needs column, without the "Needs:" prefix that the column header already says. */
function needsText(locale: Locale, id: string): string {
  const filled = ruleThreshold(locale, id);
  return filled ? stripTemplate(getMessages(locale).company.needs, filled) : "";
}

export default withPageLog("/company/[ticker]", Company);
