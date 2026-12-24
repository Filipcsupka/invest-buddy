"use client";

import { useEffect, useRef, useState } from "react";
import { currentSection } from "./current-section";

export interface Tab {
  /** Id of the element the tab scrolls to. */
  id: string;
  label: string;
}

/**
 * Sticky in-page tab bar. The links are plain anchors and work without script; with script the tab of the section
 * nearest the top of the viewport is marked with aria-current.
 */
export function TabBar({ label, tabs }: { label: string; tabs: Tab[] }) {
  const [active, setActive] = useState<string | undefined>(tabs[0]?.id);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const target = window.location.hash.slice(1);
    if (target && window.scrollY === 0) document.getElementById(target)?.scrollIntoView({ behavior: "instant" });
  }, []);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const sections = tabs.flatMap(({ id }) => {
        const element = document.getElementById(id);
        return element ? [{ id, top: element.getBoundingClientRect().top }] : [];
      });
      const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const line = (nav.current?.getBoundingClientRect().bottom ?? 0) + 24;
      setActive(currentSection(sections, line, atEnd ? { target: window.location.hash.slice(1), height: window.innerHeight } : undefined));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("hashchange", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("hashchange", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [tabs]);

  useEffect(() => {
    const bar = nav.current;
    const tab = bar?.querySelector<HTMLElement>("[aria-current]");
    if (bar && tab) bar.scrollLeft = tab.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
  }, [active]);

  return (
    <nav ref={nav} className="kit-tabs co-tabs" aria-label={label}>
      {tabs.map((tab) => (
        <a key={tab.id} href={`#${tab.id}`} aria-current={active === tab.id ? "location" : undefined}>
          {tab.label}
        </a>
      ))}
    </nav>
  );
}
