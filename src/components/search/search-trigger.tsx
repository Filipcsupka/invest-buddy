"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { createPortal } from "react-dom";
import type { SearchMessages } from "@/i18n/search-messages";
import { IconSearch } from "../icons";
import { firstVisible, isEditing, searchShortcut } from "./keyboard";
import type { SearchPage, SearchTicker } from "./match";
import type { SearchDialogProps } from "./search-dialog";
import styles from "./search-trigger.module.css";

export const SEARCH_OPEN_EVENT = "investbuddy:search-open";
const loadDialog = () => import("./search-dialog").then((module) => module.SearchDialog);
const preload = () => void loadDialog().catch(() => undefined);
const subscribe = () => () => undefined;
const shortcutLabel = () => (/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K");

export function SearchTrigger({ tickers, pages, labels, placement, onRefresh }: { tickers: readonly SearchTicker[]; pages: readonly SearchPage[]; labels: SearchMessages; placement: "side" | "bar"; onRefresh?: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [Dialog, setDialog] = useState<ComponentType<SearchDialogProps> | null>(null);
  const keys = useSyncExternalStore(subscribe, shortcutLabel, () => "");
  const refresh = useRef(onRefresh);
  useEffect(() => {
    refresh.current = onRefresh;
  }, [onRefresh]);

  const show = () => {
    const focused = document.activeElement;
    returnTo.current = focused instanceof HTMLElement && focused !== document.body ? focused : button.current;
    setOpen(true);
    refresh.current?.();
    loadDialog().then((loaded) => setDialog(() => loaded), () => setOpen(false));
  };
  const hide = () => {
    setOpen(false);
    requestAnimationFrame(() => firstVisible([returnTo.current, button.current, button.current?.closest("header")?.querySelector<HTMLElement>(".menu-toggle")])?.focus());
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = searchShortcut(event, isEditing(event.target));
      if (!shortcut) return;
      const otherDialog = !open && document.querySelector("dialog[open]");
      if (otherDialog || (open && shortcut === "open")) return;
      event.preventDefault();
      if (open) hide();
      else show();
    };
    const onRequest = () => {
      if (!open && !document.querySelector("dialog[open]")) show();
    };
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener(SEARCH_OPEN_EVENT, onRequest);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(SEARCH_OPEN_EVENT, onRequest);
    };
  }, [open]);

  return (
    <>
      <button ref={button} type="button" className={styles.trigger} data-placement={placement} aria-label={labels.open} title={labels.open} aria-haspopup="dialog" aria-expanded={open} aria-keyshortcuts="Meta+K Control+K /" onPointerEnter={preload} onFocus={preload} onClick={show}>
        <IconSearch />
        <span className={`nav-text ${styles.label}`}>{labels.trigger}</span>
        <kbd className={`nav-text ${styles.keys}`} aria-hidden="true">{keys}</kbd>
      </button>
      {open && Dialog ? createPortal(<Dialog tickers={tickers} pages={pages} labels={labels} onClose={hide} onRefresh={onRefresh} />, document.body) : null}
    </>
  );
}
