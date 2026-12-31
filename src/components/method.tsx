import { getMessages, type Locale } from "@/i18n";
import type { Verdict } from "@/engine/ticker-decision";
import type { StateKey } from "@/i18n/rules";
import { decisionWords } from "@/i18n/ticker-decision";
import { MiniTrack, StatusIcon, statusLabel, steps } from "./status-slider";
import styles from "./status-slider.module.css";

const legendOrder = ["setup", "watch", "wait", "ignore", "broken", "insufficient"] as const;

/** The five steps plus gray: points, meaning, coverage and what the chips are. Top row is the highest step. */
export function StatusLegend({ locale, adviceOutput }: { locale: Locale; adviceOutput: boolean }) {
  const m = getMessages(locale);
  return (
    <div className="status-legend">
      <p className="prose">{m.status.legendLede}</p>
      <div className="table-scroll" role="region" tabIndex={0} aria-label={m.status.legendTitle}>
      <table className={styles.legend}>
        <caption className="visually-hidden">{m.status.legendTitle}</caption>
        <thead>
          <tr>
            <th scope="col">{m.status.legendStep}</th>
            <th scope="col">{m.status.columns.points}</th>
            <th scope="col">{m.status.legendMeaning}</th>
          </tr>
        </thead>
        <tbody>
          {legendOrder.map((state) => (
            <tr key={state} data-state={state}>
              <th scope="row">
                <span className={styles.cell} data-state={state}>
                  <MiniTrack position={state === "insufficient" ? null : steps.indexOf(state)} />
                  <StatusIcon state={state} />
                  <span className={styles.cellLabel}>{statusLabel(m, state, adviceOutput)}</span>
                </span>
              </th>
              <td className="num">{m.status.ranges[state]}</td>
              <td>
                {m.status.meaning[state]}
                {state === "broken" ? <> <a className={styles.legendLink} href="#rejection">{m.methodology.rejectionTitle}</a></> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <h3>{m.status.legendMissingTitle}</h3>
      <p className="prose">{m.status.legendMissing}</p>
      <h3>{m.status.legendConfirmTitle}</h3>
      <p className="prose">{m.status.legendConfirm}</p>
    </div>
  );
}

/** Static row of the five steps and gray for the home page. */
export function StatusSteps({ locale, adviceOutput }: { locale: Locale; adviceOutput: boolean }) {
  const m = getMessages(locale);
  return (
    <ol className={styles.stepRow}>
      {[...steps, "insufficient" as const].map((state, index) => (
        <li key={state}>
          <span className={styles.cell} data-state={state}>
            <MiniTrack position={state === "insufficient" ? null : index} />
            <StatusIcon state={state} />
            <span className={styles.cellLabel}>{statusLabel(m, state, adviceOutput)}</span>
          </span>
          <span className={styles.stepRange}>{m.status.ranges[state]}</span>
        </li>
      ))}
    </ol>
  );
}

export const VERDICT_STATE = { buy: "setup", watch: "watch", hold: "wait", "thesis-broken": "broken", insufficient: "insufficient" } as const satisfies Record<Verdict, StateKey>;

export function VerdictStates({ locale }: { locale: Locale }) {
  const m = getMessages(locale);
  const t = m.methodology.verdictMap;
  const verdicts = decisionWords(locale).verdict;
  return (
    <div className="status-legend" data-verdict-states="">
      <p className="prose">{t.lede}</p>
      <div className="table-scroll" role="region" tabIndex={0} aria-label={t.title}>
        <table className={styles.legend}>
          <caption className="visually-hidden">{t.title}</caption>
          <thead>
            <tr>
              <th scope="col">{t.colVerdict}</th>
              <th scope="col">{t.colState}</th>
              <th scope="col">{t.colWhen}</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(VERDICT_STATE) as Verdict[]).map((verdict) => {
              const state = VERDICT_STATE[verdict];
              return (
                <tr key={verdict} data-verdict={verdict} data-state={state}>
                  <th scope="row">{verdicts[verdict]}</th>
                  <td>
                    <span className={styles.cell} data-state={state}>
                      <MiniTrack position={state === "insufficient" ? null : steps.indexOf(state)} />
                      <StatusIcon state={state} />
                      <span className={styles.cellLabel}>{m.status.labels[state]}</span>
                    </span>
                  </td>
                  <td>{t.when[verdict]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="prose">{t.notNow}</p>
    </div>
  );
}
