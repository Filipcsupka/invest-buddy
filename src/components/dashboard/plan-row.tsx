import Link from "next/link";
import { IconArrowRight } from "@/components/icons";
import { fill, type Locale } from "@/i18n";
import { getPathMessages } from "@/i18n/path-messages";
import { PLAN_PRICES, formatEur } from "@/app/[locale]/pricing/plans";
import styles from "./plan-row.module.css";

const plans = ["overview", "passive", "active"] as const;

export function PlanRow({ locale }: { locale: Locale }) {
  const t = getPathMessages(locale);
  return (
    <section className={`kit-card ${styles.row}`} aria-labelledby="plan-row-title" data-plan-row="">
      <h2 id="plan-row-title" className={styles.title}>{t.row.title}</h2>
      <ul className={styles.plans}>
        {plans.map((id) => (
          <li key={id} data-plan={id}>
            <strong>{t.paths[id].plan}</strong>
            <span>{t.paths[id].name}</span>
            {id === "overview" ? null : <span className="num">{fill(t.perMonth, { price: formatEur(locale, PLAN_PRICES[id].monthlyEur) })}</span>}
          </li>
        ))}
      </ul>
      <Link className={`arrow-link ${styles.action}`} href={`/${locale}/pricing`} prefetch={false}>
        {t.row.action}
        <IconArrowRight />
      </Link>
      <p className={styles.vat}>{t.vat}</p>
    </section>
  );
}
