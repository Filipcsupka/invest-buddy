import { areaLabel, type Area } from "@/components/kit";
import type { Locale } from "@/i18n";
import styles from "./overview-block.module.css";

export function AreaTitle({ id, locale, area }: { id: string; locale: Locale; area: Area }) {
  return <h2 id={id} className={styles.title} data-area={area}><span className={styles.dot} aria-hidden="true" />{areaLabel(locale, area)}</h2>;
}
