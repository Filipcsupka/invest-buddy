import { IntentLink } from "@/components/kit/intent-link";
import type { ReactNode } from "react";
import { fill, getMessages, type Locale } from "@/i18n";
import { getScoreStripMessages } from "@/i18n/score-strip-messages";
import { CompanyHeader } from "./kit/company-header";
import { kitState } from "./kit/types";
import { type ScreenRow } from "./view-model";
import styles from "./score-strip.module.css";
import { identityText } from "@/db/instrument-identities";

/** How many names the strip shows. Twelve links keep the dashboard payload small however large the universe is. */
export const SCORE_STRIP_LIMIT = 12;

const PHONE_CARD_LIMIT = 8;

export interface ScoreTile { key: string; href: string; name: string; detail?: string; percentLabel: string; mark: ReactNode; label: string }

function TileBlock({ id, title, note, children }: { id: string; title: string; note: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.block} aria-labelledby={id}>
      <h3 id={id} className={styles.title}>{title}</h3>
      {children}
      <p className={styles.note}>{note}</p>
    </section>
  );
}

export function ScoreTiles({ id, title, note, tiles, describedBy }: { id: string; title: string; note: ReactNode; tiles: ScoreTile[]; describedBy?: string }) {
  return (
    <TileBlock id={id} title={title} note={note}>
      <ol className={styles.tiles}>
        {tiles.map((tile, index) => (
          <li key={tile.key}>
            <IntentLink className={styles.tile} href={tile.href} aria-label={tile.label} aria-describedby={describedBy}>
              <span className={styles.rank} aria-hidden="true">{index + 1}</span>
              <span className={styles.name}><span className={styles.ticker}>{tile.name}</span>{tile.detail ? <span className={styles.detail}>{tile.detail}</span> : null}</span>
              <span className={styles.percent}>{tile.percentLabel}</span>
              <span className={styles.mark}>{tile.mark}</span>
            </IntentLink>
          </li>
        ))}
      </ol>
    </TileBlock>
  );
}

export function ScoreStrip({ locale, rows, total = rows.length, describedBy, held = new Set<string>() }: { locale: Locale; rows: ScreenRow[]; total?: number; describedBy?: string; held?: ReadonlySet<string> }) {
  const t = getScoreStripMessages(locale);
  const heldLabel = getMessages(locale).portfolio.held;
  const ranked = rows.filter((row) => row.percent !== null && row.percentLabel !== null).slice(0, SCORE_STRIP_LIMIT);
  if (ranked.length === 0) return null;
  const note = (n: number) => fill(t.note, { n, total });
  return (
    <TileBlock id="score-strip-title" title={t.title} note={ranked.length > PHONE_CARD_LIMIT ? <><span className={styles.wideOnly}>{note(ranked.length)}</span><span className={styles.phoneOnly}>{note(PHONE_CARD_LIMIT)}</span></> : note(ranked.length)}>
      <ol className={`${styles.tiles} ${styles.cards}`}>
        {ranked.map((row) => {
          const flag = held.has(row.ticker) ? heldLabel : undefined;
          return (
            <li key={row.ticker}>
              <IntentLink className={`${styles.tile} ${styles.card}`} href={`/${locale}/company/${row.ticker}`} aria-label={[`${row.ticker}: ${row.statusAria}`, flag, row.identity && identityText(row.identity, locale)].filter(Boolean).join(" · ")} aria-describedby={describedBy}>
                <CompanyHeader variant="card" locale={locale} ticker={row.ticker} name={row.identity?.name ?? row.name} verdict={kitState(row.state, Boolean(row.pullbackLabel))} verdictLabel={row.pullbackLabel ?? row.stateLabel} scores={row.scores} flag={flag} />
              </IntentLink>
            </li>
          );
        })}
      </ol>
    </TileBlock>
  );
}
