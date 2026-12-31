"use client";
import { IntentLink } from "./intent-link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { EtfBand } from "@/engine/etf-bands";
import { IconArrowRight } from "../icons";
import { IconPause, IconPlay } from "./kit-icons";
import { StateChip } from "./state-chip";
import type { KitState } from "./types";
import type { InstrumentIdentity } from "@/db/instrument-identities";
import type { Locale } from "@/i18n";
import { InstrumentIdentityLine } from "../instrument-identity";

export interface StateChange {
  ticker: string;
  identity?: InstrumentIdentity;
  locale?: Locale;
  from: KitState | EtfBand;
  to: KitState | EtfBand;
  fromLabel: string;
  toLabel: string;
  /** Company page, for example `/en/company/NVDA`. */
  href?: string;
  /** Full sentence for screen readers, for example "NVDA: Watching to Conditions met". */
  sentence: string;
}

export interface StateStripProps {
  /** Visible label and region name, for example "State changes, 16 Oct 2026". */
  label: string;
  changes: StateChange[];
  /** Text when `changes` is empty. */
  empty: string;
  pauseLabel: string;
  playLabel: string;
  /** Seconds per item for one pass. Default 7, slow enough to read every chip. */
  secondsPerItem?: number;
}

const etfBands: readonly string[] = ["rulesMet", "mostlyMet", "partlyMet", "fewMet"];

function StripMark({ value, label }: { value: KitState | EtfBand; label: string }) {
  return etfBands.includes(value) ? <span className="kit-band" data-band={value}>{label}</span> : <StateChip state={value as KitState} label={label} size="sm" />;
}

/**
 * A slow strip of the latest state changes. It moves only while it is on screen and the visitor is not
 * hovering, focusing or pausing it; the pause button meets WCAG 2.2.2. With reduced motion it is a still,
 * scrollable list without the duplicated copy. The first copy is the real list; the second is aria-hidden
 * and out of the tab order, there only to close the loop.
 */
export function StateStrip({ label, changes, empty, pauseLabel, playLabel, secondsPerItem = 7 }: StateStripProps) {
  const [paused, setPaused] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  if (!changes.length) {
    return (
      <section className="kit-strip" aria-label={label} data-empty="">
        <p className="kit-strip-label">{label}</p>
        <p className="kit-strip-empty">{empty}</p>
      </section>
    );
  }
  const single = changes.length === 1;
  const items = (copy: boolean) =>
    changes.map((change) => {
      const body = (
        <>
          <span className="kit-strip-visual" aria-hidden="true">
            <span className="kit-strip-ticker">{change.ticker}</span>
            {change.identity && change.locale ? <InstrumentIdentityLine identity={change.identity} locale={change.locale} compact copy={false} /> : null}
            <StripMark value={change.from} label={change.fromLabel} />
            <IconArrowRight className="icon kit-strip-arrow" />
            <StripMark value={change.to} label={change.toLabel} />
          </span>
          <span className="visually-hidden">{change.sentence}</span>
        </>
      );
      return (
        <li key={`${copy ? "b" : "a"}-${change.ticker}`} className="kit-strip-item">
          {change.href ? (
            <IntentLink href={change.href} className="kit-strip-link" tabIndex={copy ? -1 : undefined}>
              {body}
            </IntentLink>
          ) : (
            <span className="kit-strip-link">{body}</span>
          )}
        </li>
      );
    });
  return (
    <section ref={ref} className="kit-strip" aria-label={label} data-paused={paused || offscreen ? "" : undefined} style={{ "--strip-duration": `${Math.max(changes.length, 3) * secondsPerItem}s` } as CSSProperties}>
      <div className="kit-strip-head">
        <p className="kit-strip-label">{label}</p>
        {!single && <button type="button" className="kit-strip-toggle" onClick={() => setPaused((p) => !p)}>
          {paused ? <IconPlay /> : <IconPause />}
          <span>{paused ? playLabel : pauseLabel}</span>
        </button>}
      </div>
      <div className="kit-strip-viewport">
        <div className="kit-strip-rail" data-static={single ? "" : undefined}>
          <ul className="kit-strip-list">{items(false)}</ul>
          {!single && <ul className="kit-strip-list kit-strip-copy" aria-hidden="true">{items(true)}</ul>}
        </div>
      </div>
    </section>
  );
}
