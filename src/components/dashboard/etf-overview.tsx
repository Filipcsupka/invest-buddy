import { AdrLine } from "@/components/disclaimer";
import { SampleStamp } from "@/components/operator-disclosure";
import { SCORE_STRIP_LIMIT, ScoreTiles } from "@/components/score-strip";
import { StateStrip, type StateChange } from "@/components/kit";
import { AreaTitle } from "./area-title";
import type { EtfBandChanges } from "@/data/etf-state-changes";
import { topOrder, type TopRatedGroup } from "@/db/etf-catalog";
import { fill, formatDate, formatScorePercent, getMessages, type Locale } from "@/i18n";
import { dashboardCopy } from "@/i18n/dashboard-messages";
import { getEtfMessages } from "@/i18n/etf-messages";
import { getKitMessages } from "@/i18n/kit-messages";
import styles from "./overview-block.module.css";

export function EtfOverview({ locale, bands, top }: { locale: Locale; bands: EtfBandChanges; top: { groups: TopRatedGroup[]; sample: boolean } }) {
  const d = dashboardCopy(locale);
  const e = getEtfMessages(locale);
  const k = getKitMessages(locale);
  const asOf = bands.asOf;
  const label = asOf ? fill(d.etfStripLabel, { date: formatDate(locale, asOf) }) : fill(d.etfStripLabel, { date: "" }).replace(/[,\s]+$/, "");
  const strip: StateChange[] = bands.changes.map((change) => {
    const ticker = change.mnemonic ?? change.name;
    const [fromLabel, toLabel] = [e.scoreStates[change.from], e.scoreStates[change.to]];
    return { ticker, from: change.from, to: change.to, fromLabel, toLabel, href: `/${locale}/etf/fund/${encodeURIComponent(change.listingKey)}`, sentence: fill(k.strip.changed, { ticker, from: fromLabel, to: toLabel }) };
  });
  const funds = top.groups.flatMap((group) => group.funds)
    .sort(topOrder)
    .slice(0, SCORE_STRIP_LIMIT);
  return (
    <section className={styles.block} aria-labelledby="etf-block-title" data-etf-block="">
      <div className={styles.head}>
        <AreaTitle id="etf-block-title" locale={locale} area="etf" />
        {top.sample && <SampleStamp text={getMessages(locale).common.sample} />}
      </div>
      <StateStrip label={label} changes={strip} empty={bands.comparable ? d.etfStripEmpty : d.etfStripHistory} pauseLabel={k.strip.pause} playLabel={k.strip.play} />
      {funds.length ? <ScoreTiles id="etf-top-title" title={d.etfTopTitle} describedBy="etf-disclaimer" note={fill(d.etfTopNote, { n: funds.length })}
        tiles={funds.map((fund) => {
          const band = e.scoreStates[fund.band];
          const score = formatScorePercent(locale, fund.percent);
          return { key: fund.listingKey, href: `/${locale}/etf/fund/${encodeURIComponent(fund.listingKey)}`, name: fund.mnemonic ?? fund.name, detail: fund.mnemonic ? fund.name : undefined, percentLabel: score,
            label: fill(d.etfTile, { name: fund.name, band: fund.incompleteData ? `${band}, ${e.scoreIncomplete}` : band, score }),
            mark: <><span className="kit-band" data-band={fund.band}>{band}</span>{fund.incompleteData ? <span>{e.scoreIncomplete}</span> : null}</> };
        })} /> : <p className="notice">{e.topEmpty}</p>}
      <AdrLine id="etf-disclaimer" text={getMessages(locale).common.disclaimer} />
    </section>
  );
}
