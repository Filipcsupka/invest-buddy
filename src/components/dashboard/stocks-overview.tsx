import { AdrLine } from "@/components/disclaimer";
import { ScoreStrip } from "@/components/score-strip";
import { StateStrip, kitState, type StateChange } from "@/components/kit";
import type { ScreenRow } from "@/components/view-model";
import type { StateChangeRow } from "@/data/state-changes";
import { fill, formatDate, getMessages, type Locale } from "@/i18n";
import { getKitMessages } from "@/i18n/kit-messages";
import { AreaTitle } from "./area-title";
import styles from "./overview-block.module.css";
import { identityText, type InstrumentIdentity } from "@/db/instrument-identities";

export function StocksOverview({ locale, rows, total = rows.length, identities = new Map(rows.map((row) => [row.ticker, row.identity])), moved, session, held }: {
  locale: Locale; rows: ScreenRow[]; total?: number; identities?: ReadonlyMap<string, InstrumentIdentity | undefined>; moved: StateChangeRow[]; session: string; held?: ReadonlySet<string>;
}) {
  const m = getMessages(locale);
  const k = getKitMessages(locale);
  const changes: StateChange[] = moved.map(({ ticker, from, to }) => {
    const [fromLabel, toLabel] = [m.status.labels[from], m.status.labels[to]];
    const identity = identities.get(ticker);
    return { ticker, identity, locale, from: kitState(from), to: kitState(to), fromLabel, toLabel, href: `/${locale}/company/${ticker}`, sentence: `${fill(k.strip.changed, { ticker, from: fromLabel, to: toLabel })}${identity ? ` · ${identityText(identity, locale)}` : ""}` };
  });
  const label = `${locale === "sk" ? "Zmeny stavu podľa skóre" : "Stored score state changes"} · ${session ? fill(k.strip.label, { date: formatDate(locale, session) }) : fill(k.strip.label, { date: "" }).replace(/[,\s]+$/, "")}`;
  return (
    <section className={styles.block} aria-labelledby="stocks-block-title" data-stocks-block="">
      <div className={styles.head}><AreaTitle id="stocks-block-title" locale={locale} area="stocks" /></div>
      <StateStrip label={label} changes={changes} empty={k.strip.empty} pauseLabel={k.strip.pause} playLabel={k.strip.play} />
      <ScoreStrip locale={locale} rows={rows} total={total} describedBy="stocks-disclaimer" held={held} />
      <AdrLine id="stocks-disclaimer" text={m.common.disclaimer} />
    </section>
  );
}
