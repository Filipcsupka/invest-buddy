"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { SearchMessages } from "@/i18n/search-messages";
import { IconCross, IconSearch } from "../icons";
import { nextActive } from "./keyboard";
import { searchEntries, type SearchPage, type SearchTicker } from "./match";
import { onReturn, previewRequested } from "./refresh";
import styles from "./search-dialog.module.css";

export type SearchDialogProps = { tickers: readonly SearchTicker[]; pages: readonly SearchPage[]; labels: SearchMessages; onClose: () => void; onRefresh?: () => void };

export function SearchDialog({ tickers, pages, labels, onClose, onRefresh }: SearchDialogProps) {
  const router = useRouter();
  const preview = previewRequested(useSearchParams().toString());
  const shownPreview = useRef(preview);
  const refresh = useRef(onRefresh);
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const groups = searchEntries(query, tickers, pages);
  const hits = groups.flatMap((group) => group.items);
  const current = Math.min(active, Math.max(hits.length - 1, 0));
  const optionId = (index: number) => `${id}-option-${index}`;
  const status = !query.trim() ? labels.hint : hits.length ? labels.count.replace("{n}", String(hits.length)) : labels.empty.replace("{query}", () => query.trim());

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  useEffect(() => {
    refresh.current = onRefresh;
  }, [onRefresh]);
  useEffect(() => onReturn(window, document, () => refresh.current?.()), []);
  useEffect(() => {
    if (shownPreview.current === preview) return;
    shownPreview.current = preview;
    refresh.current?.();
  }, [preview]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [current, query]);

  const open = (index: number) => {
    const hit = hits[index];
    if (!hit) return;
    dialog.current?.close();
    router.push(hit.href);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    const next = nextActive(event.key, current, hits.length);
    if (next !== null) setActive(next);
    else if (event.key === "Enter") open(current);
    else return;
    event.preventDefault();
  };

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label={labels.title} data-lenis-prevent="" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className={styles.panel}>
        <div className={styles.field}>
          <IconSearch />
          <input
            type="text"
            role="combobox"
            inputMode="search"
            enterKeyHint="go"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            className={styles.input}
            aria-label={labels.inputLabel}
            aria-autocomplete="list"
            aria-expanded={hits.length > 0}
            aria-controls={`${id}-list`}
            aria-activedescendant={hits.length ? optionId(current) : undefined}
            placeholder={labels.placeholder}
            value={query}
            onChange={(event) => { setQuery(event.target.value); setActive(0); }}
            onKeyDown={onKeyDown}
          />
          <button type="button" className={styles.close} aria-label={labels.close} title={labels.close} onClick={() => dialog.current?.close()}><IconCross /></button>
        </div>
        <div ref={list} id={`${id}-list`} role="listbox" aria-label={labels.results} className={styles.list}>
          {groups.map((group) => (
            <div key={group.kind} role="group" aria-labelledby={`${id}-${group.kind}`}>
              <div id={`${id}-${group.kind}`} role="presentation" className={styles.group}>{labels[group.kind]}</div>
              {group.items.map((hit) => {
                const index = hits.indexOf(hit);
                return (
                  <div key={hit.href} id={optionId(index)} role="option" aria-selected={index === current} className={styles.option} onMouseMove={() => setActive(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => open(index)}>
                    {hit.ticker ? <strong className={styles.ticker}>{hit.ticker} </strong> : null}
                    <span className={styles.name}>{hit.name}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className={styles.foot}>
          <p role="status" className={styles.status}>{status}</p>
          <p className={styles.keys}>{labels.keys}</p>
        </div>
      </div>
    </dialog>
  );
}
