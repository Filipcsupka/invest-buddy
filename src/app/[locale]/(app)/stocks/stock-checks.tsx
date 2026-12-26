"use client";

import { Fragment } from "react";
import styles from "../scanner/scanner.module.css";

export function StockChecks({ title, label, paths }: {
  title: string;
  label: string;
  paths: readonly { label: string; checks: readonly string[] }[];
}) {
  return (
    <details className={styles.checks}>
      <summary aria-label={label}>{title}</summary>
      {paths.map(({ label, checks }) => (
        <Fragment key={label}>
          <strong>{label}</strong>
          <ul>{checks.map((check) => <li key={check}>{check}</li>)}</ul>
        </Fragment>
      ))}
    </details>
  );
}
