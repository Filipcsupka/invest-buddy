"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { StateChip } from "@/components/kit/state-chip";
import type { ScannerState } from "./filters";
import styles from "./scanner.module.css";

export function ScannerGroup({ state, label, count, range, first, selected, children }: {
  state: ScannerState;
  label: string;
  count: number;
  range: string;
  first: boolean;
  selected: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // Open everywhere by default (no JS, print, desktop). Narrow screens collapse every group but the first non-empty or the selected one.
    if (!first && !selected && window.matchMedia("(max-width: 900px)").matches && ref.current) ref.current.open = false;
  }, [first, selected]);
  return <details ref={ref} id={`scanner-group-${state}`} className={styles.group} data-state={state} open>
    <summary className={styles.groupHead}>
      <span className={styles.groupTitle}><StateChip state={state === "drawdown" ? "setup" : state} label={label} size="md" /><span className={styles.groupCount}>{count}</span></span>
      <span className={styles.groupRange}>{range}</span><span className={styles.chevron} aria-hidden="true" />
    </summary>
    {children}
  </details>;
}
