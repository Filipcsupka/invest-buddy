import { IntentLink } from "@/components/kit/intent-link";
import type { ReactNode } from "react";
import { AuthDialogLink } from "@/components/auth/auth-dialog";
import { Disclaimer } from "@/components/disclaimer";
import { StateChip, kitState } from "@/components/kit";
import { SampleStamp } from "@/components/operator-disclosure";
import { fill, getMessages, plural, type Locale } from "@/i18n";
import { dualWords } from "@/i18n/dual-score";
import { TIER_LIMITS } from "@/config/tiers";
import { getPricingMessages } from "@/i18n/pricing-messages";
import { ruleGroups, type RuleId, type StateKey } from "@/i18n/rules";
import { getWelcomeMessages } from "@/i18n/welcome-messages";
import { SAMPLE_HISTORY_DAYS, sampleRows, specimenRow } from "./sample-data";
import { Chip, G, Mark } from "./glyphs";
import { SignedInSwap } from "./signed-in-swap";
import styles from "./welcome.module.css";

const SCORE_NAMES = ["data", "technical"] as const;
const label = (locale: Locale, state: StateKey, pullback = false) => (pullback ? getMessages(locale).states.pullback : getMessages(locale).states[state]);

function SectionHead({ id, title, lede, link }: { id: string; title: string; lede?: string; link?: ReactNode }) {
  return (
    <header className={styles.head}>
      <div>
        <h2 id={id} className={styles.h2} data-w="reveal">{title}</h2>
        {lede ? <p className={styles.lede}>{lede}</p> : null}
      </div>
      {link}
    </header>
  );
}

const arrow = (href: string, text: string) => <IntentLink className="arrow-link" href={href}>{text}<G g="arrow" /></IntentLink>;

/* ---------- 1. Hero ---------- */

export function WelcomeHero({ locale }: { locale: Locale }) {
  const m = getMessages(locale);
  const t = getWelcomeMessages(locale).hero;
  const rows = sampleRows().slice(0, 5);
  const words = dualWords(locale);
  const dis = "welcome-board-disclaimer";
  return (
    <section className={`frame ${styles.hero}`} aria-labelledby="welcome-title" data-w="hero">
      <div className={styles.heroPanel} data-w="spotlight">
        <div className={styles.heroGrid} aria-hidden="true" />
        <div className={styles.heroAurora} aria-hidden="true" data-w="aurora"><span /><span /></div>
        <div className={styles.heroGlow} aria-hidden="true" data-w="glow" />
        <div className={styles.heroCopy}>
          <h1 id="welcome-title" className={styles.heroTitle}>{t.title}</h1>
          <p className={styles.heroLede}>{t.lede}</p>
          <div className={styles.heroActions}>
            <SignedInSwap
              signedOut={<AuthDialogLink locale={locale} next={`/${locale}`} className={`button cta ${styles.ctaBig}`}><span data-w="magnetic-inner">{t.primary}</span><G g="arrow" /></AuthDialogLink>}
              signedIn={<IntentLink className={`button cta ${styles.ctaBig}`} href={`/${locale}/dashboard`}>{t.signedIn}<G g="arrow" /></IntentLink>}
            />
            <IntentLink className={styles.ghostLink} href={`/${locale}/methodology`}>{t.secondary}</IntentLink>
          </div>
          <ul className={styles.heroNotes}>
            {t.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
        <div className={styles.boardWrap} data-w="tilt">
          <div className={styles.board} role="group" aria-labelledby="board-title" data-w="board">
            <header className={styles.boardHead}>
              <h2 id="board-title" className={styles.boardTitle}>{t.boardTitle}</h2>
              <SampleStamp text={t.boardStamp} />
            </header>
            <ol className={styles.boardList}>
              {rows.map((row, i) => {
                const state = kitState(row.state);
                return (
                  <li key={row.company.ticker} className={styles.boardRow}>
                    <span className={`${styles.rank} num`}>{i + 1}</span>
                    <span className={styles.boardName}>
                      <span className={styles.boardTicker}>{row.company.ticker}<span className={styles.rowSample}>{t.rowSample}</span></span>
                      <span className={styles.boardCompany}>{row.company.name}</span>
                    </span>
                    <span className={styles.boardScores}>
                      {SCORE_NAMES.map((key) => (
                        <span key={key} data-score={key}>
                          <span className={styles.scoreName}>{words[key]}</span>
                          <b className="num">{row.scores[key].earned}/{row.scores[key].maximum}</b>
                        </span>
                      ))}
                    </span>
                    <span className={styles.boardChip}><Chip state={state} label={label(locale, row.state)} size="sm" describedBy={dis} /></span>
                  </li>
                );
              })}
            </ol>
            <footer className={styles.boardFoot}>
              <p className={styles.boardNote}>{t.boardNote}</p>
              <Disclaimer id={dis} text={m.common.disclaimer} compact />
            </footer>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- 3. Score story ---------- */

const SCORE_KEYS = { fundamentals: "data", technical: "technical", macro: "macro" } as const;

export function ScoreStory({ locale }: { locale: Locale }) {
  const m = getMessages(locale);
  const t = getWelcomeMessages(locale).build;
  const words = dualWords(locale);
  const row = specimenRow();
  const hits = new Map(row.result.ruleHits.map((hit) => [hit.id, hit]));
  const specimen = fill(t.specimen, { name: row.company.name, ticker: row.company.ticker });
  const resultOf = (id: RuleId) => {
    const hit = hits.get(id);
    return !hit || hit.unknown ? "none" : hit.matched ? "pass" : "fail";
  };
  return (
    <section className={`frame ${styles.section}`} aria-labelledby="story-title">
      <SectionHead id="story-title" title={t.title} lede={t.lede} link={arrow(`/${locale}/methodology`, t.method)} />
      <div className={styles.story}>
        <div className={styles.stage}>
          <div className={`kit-card ${styles.meter}`} data-tone="navy">
            <p className={styles.meterHead}>
              <span className={styles.meterName}>{specimen}</span>
              <SampleStamp text={m.common.sample} />
            </p>
            <dl className={styles.meterFigures}>
              {SCORE_NAMES.map((key) => (
                <div key={key} className={styles.figure} data-score={key}>
                  <dt className={styles.figureLabel}>{words[key]}</dt>
                  <dd className={`${styles.figureValue} num`}>{row.scores[key].earned}/{row.scores[key].maximum}</dd>
                </div>
              ))}
            </dl>
            <p className={styles.meterMacro} data-score="macro">
              <span>{words.macro}</span>
              <span className="num">{row.scores.macro.earned}/{row.scores.macro.maximum}</span>
            </p>
            <StateChip state={kitState(row.state)} label={label(locale, row.state)} size="md" />
            <p className={styles.result}>{fill(t.result, { ticker: row.company.ticker, data: row.scores.data.earned, technical: row.scores.technical.earned, state: label(locale, row.state) })}</p>
            <p className={styles.meterBands}>{t.thresholds}</p>
            <Disclaimer text={m.common.disclaimer} compact />
          </div>
        </div>
        <ol className={styles.rules} aria-label={specimen}>
          {ruleGroups.map((group) => {
            const key = SCORE_KEYS[group.group];
            return (
              <li key={group.group} className={styles.ruleGroup} data-group-id={group.group}>
                <h3 className={styles.ruleGroupName}>
                  <span>{words[key]}</span>
                  <span className="num">{row.scores[key].earned}/{row.scores[key].maximum}</span>
                  {key === "macro" ? <small>{t.context}</small> : null}
                </h3>
                <ol className={styles.ruleList}>
                  {group.rules.map((rule) => {
                    const result = resultOf(rule.id);
                    return (
                      <li key={rule.id} data-result={result}>
                        <Mark result={result} />
                        <span>{m.rules[rule.id]}</span>
                        <span><b>{result === "pass" ? t.pass : result === "fail" ? t.fail : t.none}</b>{plural(locale, t.points, rule.points)}</span>
                      </li>
                    );
                  })}
                </ol>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* ---------- 5. Tiers ---------- */

/** "Showing 90 days of 400 days" for the sample score history: the free window from TIER_LIMITS, the total is a SAMPLE figure. */
export function historyDepth(locale: Locale): string {
  const pm = getPricingMessages(locale);
  const shown = TIER_LIMITS.free.scoreHistoryDays ?? SAMPLE_HISTORY_DAYS;
  return fill(pm.locks.depth, { shown: plural(locale, pm.days, shown), total: plural(locale, pm.days, SAMPLE_HISTORY_DAYS), older: plural(locale, pm.days, SAMPLE_HISTORY_DAYS - shown) });
}
