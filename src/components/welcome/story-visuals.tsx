import type { CSSProperties } from "react";
import { SampleStamp } from "@/components/operator-disclosure";
import { fill, getMessages, type Locale } from "@/i18n";
import { dualWords } from "@/i18n/dual-score";
import { ruleGroups, type StateKey } from "@/i18n/rules";
import { ruleDetail, rulePointsText, ruleThreshold } from "@/i18n/score-text";
import { getWelcomeStoryMessages } from "@/i18n/welcome-messages-story";
import { Chip, G, Mark } from "./glyphs";
import { sampleHistory, sampleRows } from "./sample-data";
import s from "./story.module.css";

/*
 * Data-rich blocks for the Welcome story. Every figure here is SAMPLE data from the invented sample universe, scored by the real engine.
 * Nothing reads the store or the network.
 * Markup is kept lean on purpose (styling by structure, not a class per cell): every element is sent twice, as HTML and RSC payload.
 */

const SCORE_KEYS = { fundamentals: "data", technical: "technical", macro: "macro" } as const;
const ORDER: StateKey[] = ["setup", "watch", "wait", "ignore", "broken", "insufficient"];
const v = (n: number) => ({ "--v": Math.round(n * 1000) / 1000 }) as CSSProperties;

function CardHead({ title, lede, stamp }: { title: string; lede?: string; stamp?: string }) {
  return (
    <header className={s.cardHead}>
      <div>
        <h3 className={s.cardTitle}>{title}</h3>
        {lede ? <p>{lede}</p> : null}
      </div>
      {stamp ? <SampleStamp text={stamp} /> : null}
    </header>
  );
}

/* ---------- The sample universe at a glance: state bars and a heat strip ---------- */

export function UniverseGlance({ locale }: { locale: Locale }) {
  const m = getMessages(locale);
  const t = getWelcomeStoryMessages(locale);
  const rows = sampleRows();
  const counts = ORDER.map((state) => ({ state, n: rows.filter((row) => row.state === state).length }));
  const most = Math.max(...counts.map((c) => c.n));
  return (
    <div className={`kit-card ${s.glance}`}>
      <CardHead title={t.dist.title} stamp={t.dist.stamp} />
      <ul className={s.dist} aria-label={fill(t.dist.caption, { n: rows.length })}>
        {counts.map(({ state, n }) => (
          <li key={state} data-state={state}>
            <Chip state={state} label={m.states[state]} />
            <i style={v(n / most)} />
            <span className="num">{fill(t.dist.count, { n, total: rows.length })}</span>
          </li>
        ))}
      </ul>
      <p className={s.stripTitle}>{t.strip.title}</p>
      <ol className={s.strip}>
        {rows.map((row) => (
          <li key={row.company.ticker} data-state={row.state} style={{ flexGrow: Math.max(row.scores.data.earned + row.scores.technical.earned, 6) }}>
            {row.company.ticker}
            <span className="num">{row.scores.data.earned}/{row.scores.data.maximum} · {row.scores.technical.earned}/{row.scores.technical.maximum}</span>
          </li>
        ))}
      </ol>
      <p className={s.cardNote}>{t.strip.note}</p>
    </div>
  );
}

/* ---------- One company, every rule ---------- */

export function Checklist({ locale }: { locale: Locale }) {
  const m = getMessages(locale);
  const t = getWelcomeStoryMessages(locale).checklist;
  const words = dualWords(locale);
  const row = sampleRows()[0]!;
  const hits = new Map(row.result.ruleHits.map((hit) => [hit.id, hit]));
  return (
    <div className={`kit-card ${s.checklist}`}>
      <CardHead title={t.title} lede={t.lede} stamp={t.stamp} />
      <p className={s.checkCompany}>
        <b>{row.company.ticker}</b>
        {row.company.name}
        <Chip state={row.state} label={m.states[row.state]} />
      </p>
      <div className={s.tableScroll}>
        <table className={s.checkTable}>
          <caption className="visually-hidden">{t.title}: {row.company.name}</caption>
          <thead>
            <tr><th scope="col">{t.colRule}</th><th scope="col">{t.colNeeds}</th><th scope="col">{t.colValue}</th><th scope="col">{t.colResult}</th><th scope="col">{t.colPoints}</th></tr>
          </thead>
          {ruleGroups.map((group) => (
            <tbody key={group.group}>
              <tr><th scope="colgroup" colSpan={5}>{words[SCORE_KEYS[group.group]]}</th></tr>
              {group.rules.map((rule) => {
                const hit = hits.get(rule.id);
                const state = !hit || hit.unknown ? "no-data" : hit.matched ? "met" : "not-met";
                const result = state === "met" ? "pass" : state === "not-met" ? "fail" : "none";
                return (
                  <tr key={rule.id} data-result={result}>
                    <th scope="row">{m.rules[rule.id]}</th>
                    <td>{ruleThreshold(locale, rule.id)?.replace(/^[^:]+:\s*/, "") ?? ""}</td>
                    <td>{hit ? ruleDetail(locale, hit, row.result) : ""}</td>
                    <td><Mark result={result} />{m.common[state === "met" ? "yes" : state === "not-met" ? "no" : "unknown"]}</td>
                    <td>{rulePointsText(locale, state, rule.points)}</td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      <p className={s.checkTotal}>
        {ruleGroups.map((group) => {
          const key = SCORE_KEYS[group.group];
          return <span key={key} data-score={key}>{words[key]} <b className="num">{row.scores[key].earned}/{row.scores[key].maximum}</b></span>;
        })}
      </p>
    </div>
  );
}

/* ---------- Sample scanner with score history and a Plus continuation ---------- */

const sparkPoints = (values: number[]) =>
  values.map((value, i) => `${Math.round((i / (values.length - 1)) * 100)},${Math.round(30 - (value / 10) * 28)}`).join(" ");

export function ScannerSample({ locale }: { locale: Locale }) {
  const m = getMessages(locale);
  const t = getWelcomeStoryMessages(locale).scanner;
  const plus = getWelcomeStoryMessages(locale).areas.chips.plus;
  const words = dualWords(locale);
  const sessions = 20;
  return (
    <div className={`kit-card ${s.scanner}`}>
      <CardHead title={t.title} lede={t.lede} stamp={t.stamp} />
      <ul className={s.filters} aria-label={t.filters.label}>
        <li data-on="">{t.filters.all}</li>
        <li>{m.states.setup}</li>
        <li>{m.states.watch}</li>
        <li>{t.filters.sector}</li>
        <li data-plus=""><G g="lock" />{t.filters.minScore}<b>{plus}</b></li>
      </ul>
      <div className={s.tableScroll}>
        <table className={s.scanTable}>
          <caption className="visually-hidden">{t.title}</caption>
          <thead>
            <tr>
              <th scope="col">{t.colCompany}</th>
              <th scope="col">{t.colState}</th>
              <th scope="col">{words.data}</th>
              <th scope="col">{words.technical}</th>
              <th scope="col">{words.macro}</th>
              <th scope="col">{fill(t.colHistory, { n: sessions })}</th>
              <th scope="col"><G g="lock" />{t.colStreak}</th>
            </tr>
          </thead>
          <tbody>
            {sampleRows().map((row) => {
              const history = sampleHistory(row, sessions);
              return (
                <tr key={row.company.ticker} data-state={row.state}>
                  <th scope="row"><b>{row.company.ticker}</b>{row.company.name}</th>
                  <td><Chip state={row.state} label={m.states[row.state]} /></td>
                  {(["data", "technical"] as const).map((key) => <td key={key}>{row.scores[key].earned}/{row.scores[key].maximum}<i style={v(row.scores[key].earned / row.scores[key].maximum)} /></td>)}
                  <td>{row.scores.macro.earned}/{row.scores.macro.maximum}</td>
                  <td>
                    <svg viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label={fill(t.historyAria, { n: sessions, from: history[0]!, to: history.at(-1)! })}>
                      <polyline points={sparkPoints(history)} />
                    </svg>
                  </td>
                  <td><span className="visually-hidden">{plus}</span><i aria-hidden="true">00</i></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {/* Continuation art: blurred shapes only, no text or figures underneath. */}
        <div className={s.more}>
          <div aria-hidden="true"><i /><i /><i /></div>
          <p><G g="lock" />{t.more}</p>
        </div>
      </div>
    </div>
  );
}

/* ---------- How the track record will look: an invented series ---------- */

/** Deterministic invented index lines (no market data, no engine output): a small LCG walk so the chart is the same on every build. */
function invented(weeks: number) {
  let seed = 20261110;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const line = [100];
  const bench = [100];
  for (let i = 1; i < weeks; i++) {
    line.push(line[i - 1]! * (1 + (rnd() - 0.47) * 0.035));
    bench.push(bench[i - 1]! * (1 + (rnd() - 0.48) * 0.022));
  }
  return { line, bench };
}

export function RecordSample({ locale }: { locale: Locale }) {
  const m = getMessages(locale);
  const t = getWelcomeStoryMessages(locale).record;
  const weeks = 52;
  const { line, bench } = invented(weeks);
  const all = [...line, ...bench];
  const lo = Math.floor(Math.min(...all) / 5) * 5;
  const hi = Math.ceil(Math.max(...all) / 5) * 5;
  const W = 640;
  const H = 220;
  const x = (i: number) => Math.round((i / (weeks - 1)) * W);
  const y = (n: number) => Math.round(H - ((n - lo) / (hi - lo)) * H);
  const path = (series: number[]) => `M${series.map((n, i) => `${x(i)} ${y(n)}`).join("L")}`;
  // Misses: sample tickers whose rules broke or fell away, at fixed weeks of the invented series.
  const out = sampleRows().filter((row) => row.state === "broken").map((row) => row.company.ticker);
  const misses = [{ week: 14, ticker: out[0] ?? "TDWR" }, { week: 31, ticker: out[1] ?? "SLTM" }, { week: 44, ticker: out[0] ?? "TDWR" }];
  const ticks = Array.from({ length: Math.round((hi - lo) / 5) + 1 }, (_, i) => lo + i * 5);
  return (
    <figure className={`kit-card ${s.recordCard}`}>
      <CardHead title={t.title} lede={t.lede} stamp={t.stamp} />
      <svg className={s.chart} viewBox={`-40 -10 ${W + 50} ${H + 30}`} role="img" aria-label={fill(t.aria, { n: weeks, misses: misses.length })}>
        <g className={s.grid}>
          {ticks.map((n) => <path key={n} d={`M0 ${y(n)}H${W}`} />)}
          {ticks.map((n) => <text key={n} x={-8} y={y(n) + 4}>{n}</text>)}
        </g>
        <path className={s.benchLine} d={path(bench)} />
        <path className={s.recLine} d={path(line)} />
        {misses.map((miss) => <circle key={`${miss.week}${miss.ticker}`} className={s.miss} cx={x(miss.week)} cy={y(line[miss.week]!)} r={5} />)}
      </svg>
      <figcaption className={s.legend}>
        <span data-k="line">{t.line}</span>
        <span data-k="bench">{t.bench}</span>
        <span data-k="miss">{t.miss}</span>
        <small>{t.axis}</small>
      </figcaption>
      <div className={s.events}>
        <p>{t.events}</p>
        <ul>
          {misses.map((miss) => <li key={`${miss.week}${miss.ticker}`}><G g="broken" />{fill(t.event, { week: miss.week, ticker: miss.ticker, state: m.states.broken })}</li>)}
        </ul>
      </div>
    </figure>
  );
}
