import { IntentLink } from "@/components/kit/intent-link";
import { IconArrowRight } from "@/components/icons";
import { CountUp } from "@/components/kit/count-up";
import { StateChip } from "@/components/kit/state-chip";
import { fill, type Locale } from "@/i18n";
import type { ScannerState } from "@/app/[locale]/(app)/scanner/filters";
import { getScannerBentoMessages } from "@/i18n/scanner-bento-messages";
import styles from "./scanner-bento.module.css";

export function ScannerBento({ locale, counts, total, labels, href }: {
  locale: Locale;
  counts: Record<ScannerState, number>;
  total: number;
  labels: Record<ScannerState, string>;
  href: (state: ScannerState) => string;
}) {
  const copy = getScannerBentoMessages(locale);
  const states: ScannerState[] = ["setup", "drawdown", "watch", "wait", "broken", "insufficient"];
  return <nav className={styles.grid} aria-label={copy.summary}>
    {states.map((state) => {
      const count = counts[state];
      const share = total ? count / total * 100 : 0;
      const unit = count === 1 ? copy.tickerOne : locale === "sk" && count >= 2 && count <= 4 ? copy.tickerFew : copy.tickerMany;
      return <IntentLink key={state} className={styles.tile} data-state={state} href={`${href(state)}#scanner-results`} aria-label={fill(copy.jump, { count, unit, state: labels[state] })}>
        <span className={styles.top}><StateChip state={state === "drawdown" ? "setup" : state} label={labels[state]} size="sm" /><span className={styles.arrow} aria-hidden="true"><IconArrowRight /></span></span>
        <CountUp value={count} locale={locale} className={styles.count} />
        <span className={styles.bar} aria-hidden="true"><span style={{ width: `${share}%` }} /></span>
        <span className={styles.range}>{copy[state]}</span>
      </IntentLink>;
    })}
  </nav>;
}
