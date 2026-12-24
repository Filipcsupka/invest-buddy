import { dualWords } from "@/i18n/dual-score";
import { DualScores } from "@/components/dual-scores";
import { dualScore } from "@/engine/dual-score";
import { withPageLog } from "@/app/page-log";
import type { Metadata } from "next";
import { Disclaimer } from "@/components/disclaimer";
import Link from "next/link";
import type { CSSProperties } from "react";
import { DataTable, StateChip } from "@/components/kit";
import { KpiCard, KpiRow, RecordCard, RecordHead } from "@/components/record-parts";
import { ReadingLayout } from "@/components/reading-layout";
import "@/components/record-pages.css";
import { RULESET_DATE, RULESET_VERSION } from "@/config/rules";
import { DIP_DRAWDOWN, SCORE_WEIGHTS } from "@/engine/score";
import { ACCUMULATION_UPDOWN_RATIO } from "@/engine/indicators";
import { fill, formatNumber, formatPercent, getMessages, type Locale } from "@/i18n";
import { getKitMessages } from "@/i18n/kit-messages";
import { pageMetadata } from "@/i18n/metadata";
import { getRecordPagesMessages } from "@/i18n/record-pages-messages";
import { ruleGroups } from "@/i18n/rules";
import { resolveLocale, type LocaleParams } from "@/app/[locale]/locale";
import { profileCopy } from "@/i18n/profile-messages";
import { ETF_RULES_VERSION } from "@/engine/etf-score-config";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const m = getMessages(locale);
  return pageMetadata(locale, "/methodology", m.meta.methodologyTitle, m.meta.methodologyDescription);
}

/** Mean green-day volume must reach this multiple of red-day volume (the 1.2 factor in src/engine/indicators.ts). */
const GREEN_VOLUME_RATIO = 1.2;

const bandOrder = ["setup", "watch", "wait", "ignore", "broken", "insufficient"] as const;

function threshold(locale: Locale, id: keyof ReturnType<typeof getMessages>["ruleThresholds"]): string {
  const m = getMessages(locale);
  const green = id === "green-volume";
  return fill(m.ruleThresholds[id], {
    ratio: formatNumber(locale, green ? GREEN_VOLUME_RATIO : ACCUMULATION_UPDOWN_RATIO, green ? 1 : 2),
    min: formatPercent(locale, DIP_DRAWDOWN.min, 0),
    max: formatPercent(locale, DIP_DRAWDOWN.max, 0),
  });
}

async function Methodology({ params }: LocaleParams) {
  const locale = await resolveLocale(params);
  const m = getMessages(locale);
  const rp = getRecordPagesMessages(locale).method;
  const cols = getKitMessages(locale).rule.columns;
  const toc = [
    { id: "decision", label: locale === "sk" ? "Aktuálne vyhodnotenie" : "Current verdict" },
    { id: "score", label: m.methodology.scoreTitle },
    { id: "states", label: m.status.legendTitle },
    { id: "profiles", label: profileCopy[locale].methodTitle },
    { id: "rejection", label: m.methodology.rejectionTitle },
    { id: "drawdown", label: m.methodology.drawdownTitle },
    { id: "worked", label: m.methodology.workedTitle },
    { id: "source-labels", label: m.sources.legendTitle },
    { id: "limits", label: m.methodology.limitsTitle },
    { id: "data", label: m.methodology.dataTitle },
    { id: "etf-rating", label: locale === "sk" ? "Hodnotenie ETF" : "ETF rating" },
  ];
  const sourceLines = [m.sources.legendComputed, m.sources.legendSec, m.sources.legendTwo, m.sources.legendChecked, m.sources.legendSingle, m.sources.legendUnknown];
  const ruleCount = ruleGroups.reduce((sum, group) => sum + group.rules.length, 0);
  const example = (matched: string[]) => dualScore(Object.keys(SCORE_WEIGHTS).map((id) => ({ id, matched: matched.includes(id) })));
  const topPoints = Math.max(...ruleGroups.flatMap((group) => group.rules.map((rule) => rule.points)));
  return (
    <article className="frame page rp-article">
      <RecordHead
        title={m.methodology.title}
        lede={m.methodology.lede}
        meta={<><span className="rp-pill">{m.methodology.versionLine.replace("{version}", RULESET_VERSION).replace("{date}", RULESET_DATE)}</span><Disclaimer text={m.common.disclaimer} /></>}
        actions={<Link className="button secondary" href={`/${locale}/track-record`}>{rp.record}</Link>}
      />
      <p className="small muted">{locale === "sk" ? "Ak je pri firme uvedený ISIN, vyhľadajte ju u brokera podľa neho. Symbol u brokera sa môže líšiť." : "Search your broker by the ISIN shown with each company; broker symbols can differ."}</p>

      <KpiRow count={4}>
        <KpiCard featured label={rp.rulesLabel}>{formatNumber(locale, ruleCount)}</KpiCard>
        <KpiCard label={dualWords(locale).data}>10</KpiCard>
        <KpiCard label={dualWords(locale).technical}>10</KpiCard>
        <KpiCard label={dualWords(locale).macro}>5</KpiCard>
      </KpiRow>

      <ReadingLayout locale={locale} toc={toc}>
        <RecordCard id="decision" title={locale === "sk" ? "Aktuálne vyhodnotenie" : "Current verdict"}>
          <p className="prose">{locale === "sk" ? "Každá akcia má jedno aktuálne vyhodnotenie, ktoré vychádza z pevných pravidiel: Kúpiť, Sledovať, Držať, Téza neplatí alebo Nedostatok údajov. Pri vyhodnotení „Kúpiť“ je uvedené, či ide o „Vstup v trende“ alebo „Vstup po poklese“. Ak údaje pre skóre alebo signál chýbajú alebo sa nezhodujú, zobrazí sa „Nedostatok údajov“. „Držať“ a „Téza neplatí“ sa používajú len pri akciách, ktoré sú v referenčnom portfóliu." : "Each ticker has one current verdict from its deterministic signal: Buy, Watch, Hold, Thesis broken or Insufficient data. Buy names either Trend setup or Drawdown entry. Missing or mismatched score and signal data produce Insufficient data. Hold and Thesis broken apply only to benchmark portfolio holdings."}</p>
          <p className="prose">{dualWords(locale).policy}</p>
          <p className="prose">{dualWords(locale).provenance}</p>
          <p className="prose">{locale === "sk" ? "Každé z dvoch hlavných skóre ukazuje, akú časť z pevného maxima 10 bodov akcia získala na základe potvrdených údajov (0 až 100 %). Dostupnosť údajov sa uvádza samostatne. Za neznámy alebo neaktuálny údaj sa body nepripisujú. Neaktuálne údaje zostávajú zobrazené s dátumom ako kontext, vrátane negatívnych zistení pri držaných akciách. Opätovným prevzatím starého zdroja sa platnosť údaja neobnoví. Staršie signály, kontroly a celkové skóre z 25 bodov zostávajú v histórii." : "Each headline is confirmed earned points divided by a fixed maximum of 10 (0 to 100%). Evidence coverage is separate. Unknown or overdue evidence awards no points. Overdue facts remain dated context, including negative findings for holdings. Copying an old source does not renew a claim. Stored signals, audits and the Guide score out of 25 remain in history."}</p>
        </RecordCard>
        <RecordCard id="profiles" title={profileCopy[locale].methodTitle}><p>{profileCopy[locale].methodBody}</p></RecordCard>
        <RecordCard id="score" title={m.methodology.scoreTitle} lede={dualWords(locale).provenance} flush>
          <DataTable label={m.methodology.scoreTitle} bounded={false}>
            <thead>
              <tr>
                <th scope="col">{cols.rule}</th>
                <th scope="col">{rp.threshold}</th>
                <th scope="col" className="num">{rp.weight}</th>
              </tr>
            </thead>
            {ruleGroups.map((group) => (
              <tbody key={group.group}>
                <tr className="rp-group">
                  <th scope="rowgroup" colSpan={3}>
                    {m.groups[group.group]}
                    <span>{fill(m.methodology.groupMax, { max: group.max })}</span>
                  </th>
                </tr>
                {group.rules.map((rule) => (
                  <tr key={rule.id}>
                    <th scope="row" className="rp-rule">
                      <span className="rp-rule-name">{m.rules[rule.id]} <small>{m.groups[group.group]}</small></span>
                      <span className="rp-rule-def">{m.ruleDefinitions[rule.id]}</span>
                    </th>
                    <td className="rp-needs">{threshold(locale, rule.id)}</td>
                    <td className="num rp-weight">
                      <span className="rp-wcell">
                        <span className="rp-wbar" aria-hidden="true"><span style={{ width: `${Math.round((rule.points / topPoints) * 100)}%` }} /></span>
                        +{rule.points}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            ))}
          </DataTable>
        </RecordCard>

        <RecordCard id="states" title={locale === "sk" ? "Historické stavy celkového skóre" : "Historical Guide score states"} lede={locale === "sk" ? "Tieto pásma opisujú historické celkové skóre. O aktuálnom vstupe rozhodujú dve samostatné skóre a vstupné kontroly." : "These bands describe the stored historical score. Current entry uses the two scores and entry checks."}>
          <p className="rp-axis" aria-hidden="true">{rp.higher}</p>
          <ol className="rp-ladder">
            {bandOrder.map((state, index) => (
              <li key={state} data-state={state} style={{ "--i": index } as CSSProperties}>
                <StateChip state={state} label={m.status.labels[state]} />
                <span className="rp-ladder-range">{m.status.ranges[state]}</span>
                <p className="rp-ladder-meaning">
                  {m.status.meaning[state]}
                  {state === "broken" ? <> <a href="#rejection">{m.methodology.rejectionTitle}</a></> : null}
                </p>
              </li>
            ))}
          </ol>
          <p className="rp-axis" aria-hidden="true">{rp.lower}</p>
          <div className="rp-two">
            <div>
              <h3>{m.status.legendMissingTitle}</h3>
              <p>{m.status.legendMissing}</p>
            </div>
            <div>
              <h3>{m.status.legendConfirmTitle}</h3>
              <p>{m.status.legendConfirm}</p>
            </div>
          </div>
        </RecordCard>

        <RecordCard id="rejection" title={m.methodology.rejectionTitle}>
          <p className="prose">{m.methodology.rejectionBody}</p>
          <p className="prose">{m.methodology.historyBody}</p>
        </RecordCard>
        <RecordCard id="drawdown" title={m.methodology.drawdownTitle}>
          <p className="prose">{m.methodology.drawdownBody}</p>
          <p className="prose">{m.methodology.drawdownSources}</p>
          <ul className="prose">
            <li><a href="https://www.bauer.uh.edu/tgeorge/papers/gh4-paper.pdf">George and Hwang, The 52-Week High and Momentum Investing</a></li>
            <li><a href="https://kentdaniel.net/papers/published/jfe_16.pdf">Daniel and Moskowitz, Momentum Crashes</a></li>
            <li><a href="https://conference.nber.org/confer/2013/APf13/Frazzini_Pedersen_Asness.pdf">Asness, Frazzini and Pedersen, Quality Minus Junk</a></li>
            <li><a href="https://www.philadelphiafed.org/-/media/frbp/assets/working-papers/2021/wp21-07.pdf">Meursault and colleagues, PEAD.txt</a></li>
          </ul>
        </RecordCard>

        <RecordCard id="worked" title={m.methodology.workedTitle} lede={locale === "sk" ? "Ilustračné príklady nezávislých skóre. Nejde o aktuálne hodnotenie konkrétnych firiem." : "Illustrative independent scores. These are not current company assessments."}>
          <div className="rp-worked">
            <figure aria-label={fill(rp.exampleAria, { n: 1 })}>
              <figcaption>{locale === "sk" ? "Potvrdené tržby a zisk, slabé technické skóre" : "Confirmed revenue and earnings, weak Technicals"}</figcaption>
              <DualScores locale={locale} scores={example(["revenue-acceleration", "earnings"])} />
            </figure>
            <figure aria-label={fill(rp.exampleAria, { n: 2 })}>
              <figcaption>{locale === "sk" ? "Vysoké technické skóre, údaje o firme pod prahovou hodnotou" : "Strong technical rally, company data below threshold"}</figcaption>
              <DualScores locale={locale} scores={example(["revenue-acceleration", "above-ma", "uptrend", "green-volume", "dip"])} />
            </figure>
          </div>
          <p className="prose">{dualWords(locale).policy}</p>
          <Disclaimer text={m.common.disclaimer} id="worked-disclaimer" compact />
        </RecordCard>

        <RecordCard id="source-labels" title={m.sources.legendTitle}>
          <ul className="rp-list">
            {sourceLines.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </RecordCard>

        <RecordCard id="limits" title={m.methodology.limitsTitle} className="rp-limits">
          <p className="prose">{m.methodology.limitsBody}</p>
        </RecordCard>

        <RecordCard id="data" title={m.methodology.dataTitle}>
          <p className="prose">{process.env.DATA_MODE === "fixture" ? m.methodology.dataBody : m.methodology.dataBodyLive}</p>
        </RecordCard>

        <RecordCard id="etf-rating" title={locale === "sk" ? "Hodnotenie ETF" : "ETF rating"}>
          <p className="prose">{locale === "sk" ? `Verzia ${ETF_RULES_VERSION}. Informačné hodnotenie je podiel získaných bodov z hodnotených bodov. Potrebné sú údaje o nákladoch, veľkosti a aspoň o dvoch z týchto skupín: likvidita, štruktúra, diverzifikácia, trend a riziko. Akumulačné fondy nemajú skupinu Výnosy. Pásma sú „Spĺňa pravidlá“ od 72 %, „Väčšinou spĺňa“ od 60 %, „Čiastočne spĺňa“ od 48 % a „Spĺňa málo pravidiel“ pod 48 %. Ak má fond menej ako 70 hodnotených bodov, najvyššie možné pásmo je „Väčšinou spĺňa“ a zobrazí sa označenie „Neúplné údaje“.` : `Version ${ETF_RULES_VERSION}. This informational rating divides earned points by evidenced points. It needs Cost, Size and two of Liquidity, Structure, Diversification, Trend or Risk. Accumulating funds have no Income group. Bands are Rules met from 72%, Mostly met from 60%, Partly met from 48%, and Few met below 48%. With fewer than 70 evidenced points, the highest band is Mostly met and Incomplete data is shown.`}</p>
          <ul className="rp-list">
            {(locale === "sk" ? [
              "Náklady (20): výška TER (12) a TER v porovnaní s podobnými fondmi (8).",
              "Veľkosť a vek (12): majetok fondu v EUR (8) a vek fondu (4).",
              "Likvidita (12): medián denného obratu za 20 dní (8) a denné cenové rozpätie (4).",
              "Štruktúra (10): úplná replikácia získa 4 body, replikácia výberom časti indexu (sampling) alebo fond fondov 3 body a syntetická replikácia 1 bod. Za údaj o UCITS v katalógu fond získa 3 body, a ak údaj chýba, za vhodný domicil 2 body. Za samotný domicil získa najviac 2 body a za uvedený sledovaný index najviac 1 bod. Ak americké akcie tvoria viac ako 50 % fondu, 2 body za domicil získa len fond so sídlom v Írsku. Údaj o replikácii nie je potvrdený emitentom.",
              "Diverzifikácia (14): počet pozícií (4), podiel desiatich najväčších pozícií (4), najväčší sektor (3) a krajina alebo región (3).",
              "Trend (12): cena oproti 200-dňovému kĺzavému priemeru (3), 50-dňový kĺzavý priemer oproti 200-dňovému (2), výnos za 12 mesiacov bez posledného mesiaca (3) a pri akciových fondoch šesťmesačný výnos oproti výnosu porovnávacieho indexu alebo ETF, ak je k dispozícii (4). Svetové fondy sa porovnávajú s cenami ETF v rovnakej mene: ACWI.US alebo URTH.US pre USD, IUSQ.XETRA alebo EUNL.XETRA pre EUR. Pri iných menách porovnanie chýba.",
              "Riziko (12): ročná volatilita (4), Sharpe ratio za tri roky (4) a maximálny pokles za tri roky (4).",
              "Výnosy (8, len distribučné fondy): dividendový výnos (4) a aspoň štyri výplaty za rok alebo uvedená mesačná či štvrťročná frekvencia výplat (4).",
              "Prahové hodnoty pre náklady: TER do 0,10 / 0,20 / 0,30 / 0,50 / 0,75 % (počet bodov: 12 / 10 / 8 / 5 / 2) a poradie podľa TER medzi aspoň piatimi podobnými fondmi do 25. / 50. / 75. percentilu (počet bodov: 8 / 5 / 2).",
              "Prahové hodnoty pre veľkosť a likviditu: AUM od 1 mld. / 500 mil. / 250 mil. / 100 mil. / 50 mil. EUR (počet bodov: 8 / 6 / 4 / 3 / 1), minimálny vek v rokoch 5 / 3 / 1 (počet bodov: 4 / 3 / 1), denný obrat od 5 mil. / 1 mil. / 250 tis. / 100 tis. EUR (počet bodov: 8 / 6 / 4 / 2) a denné cenové rozpätie do 0,5 / 1 % (počet bodov: 4 / 2).",
              "Prahové hodnoty pre diverzifikáciu: aspoň 100 / 50 / 20 pozícií (počet bodov: 4 / 3 / 2), podiel desiatich najväčších pozícií do 20 / 35 / 50 % (počet bodov: 4 / 3 / 2), podiel najväčšieho sektora do 30 / 50 % (počet bodov: 3 / 2) a podiel najväčšej krajiny alebo regiónu do 60 / 80 % (počet bodov: 3 / 2).",
              "Prahové hodnoty pre trend a riziko: cena viac ako 2 % nad 200-dňovým kĺzavým priemerom (3 body), 50-dňový kĺzavý priemer nad 200-dňovým (2 body) a kladný výnos za 12 mesiacov bez posledného mesiaca (3 body). Akciový fond získa 4 body, ak jeho šesťmesačný výnos prekoná výnos dostupného porovnávacieho indexu alebo ETF. Ďalej volatilita do 15 / 20 / 25 % pri akciách a do 5 / 8 / 12 % pri dlhopisových či peňažných fondoch (počet bodov: 4 / 3 / 1), Sharpe ratio od 1 / 0,5 / 0 (počet bodov: 4 / 3 / 1), maximálny pokles za tri roky menší ako 20 / 30 % pri akciách alebo 10 / 15 % pri dlhopisoch (počet bodov: 4 / 2) a dividendový výnos od 1,5 / 0,5 % (počet bodov: 4 / 2).",
              "ETN, ETC, pákové a inverzné fondy a opčné stratégie sú mimo rozsahu hodnotenia. Stav „Nesplnené pravidlo“ dostane fond s TER nad 1,50 %, AUM pod 20 mil. EUR, vekom pod jeden rok, denným obratom pod 100 tis. EUR alebo nezhodou ISIN, ako aj produkt, ktorý nie je ETF, a fond, ktorého kotáciu sme v údajoch naposledy zaznamenali pred viac ako 30 dňami. Záverečná cena pod oboma kĺzavými priemermi znamená prerušený trend. Pri AUM pod 50 mil. EUR sa pridá označenie „Pozor“. Pri stavoch „Mimo rozsahu“, „Nesplnené pravidlo“, „Prerušený trend“ a „Nedostatok údajov“ sa percento nezobrazuje.",
            ] : [
              "Cost (20): absolute TER (12) and TER among comparable funds (8).",
              "Size and age (12): assets in EUR (8) and fund age (4).",
              "Liquidity (12): median 20-day traded value (8) and daily price range (4).",
              "Structure (10): full replication earns 4 points, sampling or fund of funds 3, and synthetic 1. A UCITS hint earns 3 or eligible domicile fallback 2; domicile and a named index earn up to 2 and 1. For US equity exposure above 50%, only Irish domicile earns the 2 points. Replication text is not issuer-confirmed.",
              "Diversification (14): holdings count (4), top-ten weight (4), largest sector (3) and country or region (3).",
              "Trend (12): price against the 200-day average (3), 50-day against 200-day average (2), 12-to-1-month return (3) and six-month return against an available benchmark proxy for equity funds (4). World funds use currency-matched ETF price series: ACWI.US or URTH.US for USD, IUSQ.XETRA or EUNL.XETRA for EUR. Other currencies keep a missing benchmark proxy.",
              "Risk (12): one-year volatility (4), three-year Sharpe ratio (4) and three-year maximum drawdown (4).",
              "Income (8, distributing funds only): yield (4) and at least four payments in a year or a stated monthly or quarterly frequency (4).",
              "Cost thresholds: TER at or below 0.10 / 0.20 / 0.30 / 0.50 / 0.75% earns 12 / 10 / 8 / 5 / 2 points. TER rank among at least five peers at or below the 25th / 50th / 75th percentile earns 8 / 5 / 2.",
              "Size and liquidity thresholds: AUM at or above EUR 1bn / 500m / 250m / 100m / 50m earns 8 / 6 / 4 / 3 / 1 points. Age at or above 5 / 3 / 1 years earns 4 / 3 / 1. Traded value at or above EUR 5m / 1m / 250k / 100k earns 8 / 6 / 4 / 2. Daily range at or below 0.5 / 1% earns 4 / 2.",
              "Diversification thresholds: at least 100 / 50 / 20 holdings earns 4 / 3 / 2 points; top-ten weight at or below 20 / 35 / 50% earns 4 / 3 / 2. Largest sector at or below 30 / 50% earns 3 / 2, and largest country or region at or below 60 / 80% earns 3 / 2.",
              "Trend and risk thresholds: price more than 2% above the 200-day average, the 50-day average above the 200-day average, and positive 12-to-1-month return earn 3 / 2 / 3 points. Equity funds earn 4 for six-month return above an available benchmark proxy. Equity volatility at or below 15 / 20 / 25% and bond or money-market volatility at or below 5 / 8 / 12% earns 4 / 3 / 1. Sharpe at or above 1 / 0.5 / 0 earns 4 / 3 / 1. Three-year drawdown better than -20 / -30% for equity or -10 / -15% for bonds earns 4 / 2. Yield at or above 1.5 / 0.5% earns 4 / 2.",
              "ETNs, ETCs, leveraged or inverse funds and options strategies are out of scope. TER above 1.50%, AUM below EUR 20m, age under one year, traded value below EUR 100k, ISIN mismatch, not_etf status or a listing unseen for more than 30 days fails a rule. A close below both averages marks a broken trend. AUM below EUR 50m adds Caution. Failed, out-of-scope, broken-trend and insufficient-data results hide the percentage.",
            ]).map((line) => <li key={line}>{line}</li>)}
          </ul>
          <p className="prose">{locale === "sk" ? "Pásma a body sú vlastné pravidlá produktu. Zdroje ku kritériám:" : "The bands and points are product rules. Sources for the criteria:"}</p>
          <ul className="rp-list">
            <li><a href="https://www.justetf.com/en-de/academy/make-the-right-etf-selection.html">{locale === "sk" ? "justETF, výber ETF" : "justETF, ETF selection"}</a></li>
            <li><a href="https://www.justetf.com/en/academy/die-richtige-etf-auswahl.html">{locale === "sk" ? "justETF, kritériá výberu" : "justETF, selection criteria"}</a></li>
            <li><a href="https://www.morningstar.com/funds/etfs-2023-tale-success-failure">{locale === "sk" ? "Morningstar, zánik ETF" : "Morningstar, ETF closures"}</a></li>
            <li><a href="https://www.morningstar.com/funds/why-funds-die">{locale === "sk" ? "Morningstar, prečo fondy zanikajú" : "Morningstar, why funds close"}</a></li>
            <li><a href="https://www.ssga.com/us/en/individual/insights/how-to-evaluate-etfs-6-things-that-matter-most">{locale === "sk" ? "State Street, hodnotenie ETF" : "State Street, ETF evaluation"}</a></li>
            <li><a href="https://www.ssga.com/us/en/institutional/insights/considerations-for-non-us-investors-us-etfs-vs-irish-ucits">{locale === "sk" ? "State Street, americké ETF a írske UCITS" : "State Street, US ETFs and Irish UCITS"}</a></li>
            <li><a href="https://www.wisdomtree.com/gb/insights/blog/dispelling-the-myth-etf-trading-volume-does-not-equal-etf-liquidity">{locale === "sk" ? "WisdomTree, objem obchodovania a likvidita" : "WisdomTree, trading volume and liquidity"}</a></li>
            <li><a href="https://www.esma.europa.eu/sites/default/files/library/2015/11/2012-44_0.pdf">{locale === "sk" ? "ESMA, usmernenia pre ETF" : "ESMA, ETF guidelines"}</a></li>
            <li><a href="https://mebfaber.com/2007/02/10/published-errrsort-of/">Faber, A Quantitative Approach to Tactical Asset Allocation, The Journal of Wealth Management (2007)</a></li>
            <li><a href="https://alphaarchitect.com/2014/09/are-uber-simple-asset-allocation-systems-robust/">{locale === "sk" ? "Faber, komentár k trendovým pravidlám" : "Faber, trend-rule commentary"}</a></li>
          </ul>
        </RecordCard>
      </ReadingLayout>
    </article>
  );
}

export default withPageLog("/methodology", Methodology);

export const dynamic = "force-dynamic";
