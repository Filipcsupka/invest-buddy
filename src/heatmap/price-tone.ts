import { intensity, type HeatMetric } from "./aggregate";
import styles from "./price-tone.module.css";

export function priceTone(metric: HeatMetric, value: number) {
  const step = intensity(metric, value);
  if (value <= (metric === "3m" ? -60 : -30) && step === 4) return styles.down5;
  return step === 0 ? styles.flat : styles[`${value > 0 ? "up" : "down"}${step}`];
}
