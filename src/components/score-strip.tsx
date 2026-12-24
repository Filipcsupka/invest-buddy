import { dualWords, dualAssessment } from "@/i18n/dual-score";
import { IntentLink } from "@/components/kit/intent-link";
import type { ReactNode } from "react";
import { fill, formatScorePercent, getMessages, type Locale } from "@/i18n";
import { getScoreStripMessages } from "@/i18n/score-strip-messages";
import { StateChip } from "./kit/state-chip";
import { kitState } from "./kit/types";
import { type ScreenRow } from "./view-model";
import styles from "./score-strip.module.css";
import { InstrumentIdentityLine } from "./instrument-identity";
import type { InstrumentIdentity } from "@/db/instrument-identities";
import { identityText } from "@/db/instrument-identities";

/** How many names the strip shows. Twelve links keep the dashboard payload small however large the universe is. */
export const SCORE_STRIP_LIMIT = 12;

export interface ScoreTile { key: string; href: string; name: string; detail?: string; identity?: InstrumentIdentity; locale?: Locale; percentLabel: string; mark: ReactNode; label: string }

export function ScoreTiles({ id, title, note, tiles, describedBy }: { id: string; title: string; note: ReactNode; tiles: ScoreTile[]; describedBy?: string }) {
  return (
    <section className={styles.block} aria-labelledby={id}>
      <h3 id={id} className={styles.title}>{title}</h3>
      <ol className={styles.tiles}>
        {tiles.map((tile, index) => (
          <li key={tile.key}>
            <IntentLink className={styles.tile} href={tile.href} aria-label={tile.label} aria-describedby={describedBy}>
              <span className={styles.rank} aria-hidden="true">{index + 1}</span>
              <span className={styles.name}><span className={styles.ticker}>{tile.name}</span>{tile.identity && tile.locale ? <InstrumentIdentityLine identity={tile.identity} locale={tile.locale} compact copy={false} /> : null}{tile.detail ? <span className={styles.detail}>{tile.detail}</span> : null}</span>
              <span className={styles.percent}>{tile.percentLabel}</span>
              <span className={styles.mark}>{tile.mark}</span>
            </IntentLink>
          </li>
        ))}
      </ol>
      <p className={styles.note}>{note}</p>
    </section>
  );
}

export function ScoreStrip({ locale, rows, total = rows.length, describedBy, held = new Set<string>() }: { locale: Locale; rows: ScreenRow[]; total?: number; describedBy?: string; held?: ReadonlySet<string> }) {
  const t = getScoreStripMessages(locale);
  const ranked = rows.filter((row) => row.percent !== null && row.percentLabel !== null).slice(0, SCORE_STRIP_LIMIT);
  if (ranked.length === 0) return null;
  return <ScoreTiles id="score-strip-title" title={t.title} describedBy={describedBy} note={fill(t.note, { n: ranked.length, total })}
    tiles={ranked.map((row) => ({ key: row.ticker, href: `/${locale}/company/${row.ticker}`, name: row.ticker, identity: row.identity, locale, detail: row.scores ? `${dualWords(locale).data} ${row.scores.data.earned}/10 · ${dualWords(locale).dataCoverage} ${row.scores.data.evidenced}/10; ${dualWords(locale).technical} ${row.scores.technical.earned}/10 (${formatScorePercent(locale, row.scores.technical.percent)}) · ${dualWords(locale).technicalCoverage} ${row.scores.technical.evidenced}/10. ${dualAssessment(locale, row.scores, row.drawdownEntry)}` : undefined, percentLabel: row.percentLabel!,
      label: `${row.ticker}: ${row.statusAria}${row.identity ? ` · ${identityText(row.identity, locale)}` : ""}`,
      mark: <><StateChip state={kitState(row.state, Boolean(row.pullbackLabel))} label={row.pullbackLabel ?? row.stateLabel} size="sm" />{held.has(row.ticker) && <span className="tag">{getMessages(locale).portfolio.held}</span>}</> }))} />;
}
