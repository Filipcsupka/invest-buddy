import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { MODAL_EVENT } from "@/components/auth/events";

/**
 * Welcome motion, loaded only by `WelcomeMotion` through a dynamic import. Spec: docs/screens/welcome/motion.md.
 *
 * Rules kept here:
 * - The server HTML is the final state. An effect only sets a start frame on elements that are still below the fold, so nothing that is
 *   already on screen jumps back.
 * - Only transform and opacity animate. No layout property is tweened.
 * - Lenis smooths wheel input only; touch and keyboard keep native scrolling. It stops while a dialog is open and when the tab is hidden.
 * - Everything is undone by the returned cleanup (gsap.context revert, listeners, Lenis destroy).
 */

const below = (el: Element) => el.getBoundingClientRect().top > window.innerHeight;

export function startWelcomeMotion(root: HTMLElement): () => void {
  gsap.registerPlugin(ScrollTrigger);
  const off: (() => void)[] = [];
  const listen = <K extends keyof WindowEventMap>(target: Window | Document | HTMLElement, type: K | string, fn: (event: never) => void, opts?: AddEventListenerOptions) => {
    target.addEventListener(type, fn as EventListener, opts);
    off.push(() => target.removeEventListener(type, fn as EventListener, opts));
  };
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* Smooth wheel scrolling, synced with ScrollTrigger on one ticker. */
  const lenis = new Lenis({ lerp: 0.11, smoothWheel: true, prevent: (node: HTMLElement) => Boolean(node.closest?.("dialog, [data-lenis-prevent]")) });
  lenis.on("scroll", ScrollTrigger.update);
  const tick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
  document.documentElement.dataset.smooth = "";

  // Same-page anchors scroll through Lenis, then move focus to the target so keyboard and screen reader users arrive there too.
  listen(document, "click", (event: MouseEvent) => {
    const link = (event.target as Element | null)?.closest?.('a[href^="#"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const id = decodeURIComponent(link.getAttribute("href")!.slice(1));
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    event.preventDefault();
    lenis.scrollTo(target, {
      offset: -16,
      onComplete: () => {
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
        history.replaceState(null, "", `#${id}`);
      },
    });
  });
  listen(window, MODAL_EVENT, (event: CustomEvent<boolean>) => (event.detail ? lenis.stop() : lenis.start()));
  listen(document, "visibilitychange", () => {
    if (document.hidden) {
      gsap.globalTimeline.pause();
      lenis.stop();
    } else {
      gsap.globalTimeline.resume();
      lenis.start();
    }
  });

  // Text and attributes the story rewrites, restored on cleanup so a later reduced-motion switch shows the final state again.
  const restore: (() => void)[] = [];

  const ctx = gsap.context(() => {
    /* Hero recedes as the page scrolls on: the board drifts up and settles back a touch. Transform only. */
    const hero = root.querySelector<HTMLElement>('[data-w="hero"]');
    const board = hero?.querySelector<HTMLElement>('[data-w="board"]');
    if (hero && board) {
      gsap.to(board, { yPercent: -6, scale: 0.97, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: true } });
    }

    /* Section headings rise word by word once, when they come into view. Only headings still below the fold are armed. */
    // The words are wrapped here, not on the server, to keep the HTML small. The heading keeps its text for assistive tech.
    root.querySelectorAll<HTMLElement>('[data-w="reveal"]').forEach((heading) => {
      if (!below(heading)) return;
      const text = heading.textContent ?? "";
      heading.setAttribute("aria-label", text);
      heading.innerHTML = "";
      const words = text.split(" ").map((word, i, all) => {
        const outer = document.createElement("span");
        outer.className = "w";
        outer.setAttribute("aria-hidden", "true");
        const inner = document.createElement("span");
        inner.textContent = word;
        outer.append(inner);
        heading.append(outer);
        if (i < all.length - 1) heading.append(" ");
        return inner;
      });
      restore.push(() => { heading.textContent = text; heading.removeAttribute("aria-label"); });
      gsap.from(words, { yPercent: 105, duration: 0.9, ease: "expo.out", stagger: 0.06, scrollTrigger: { trigger: heading, start: "top 88%", once: true } });
    });

    /* Area and tier cards lift in, staggered, once. */
    root.querySelectorAll<HTMLElement>("[data-w-group]").forEach((group) => {
      if (!below(group)) return;
      gsap.from(group.children, { y: 28, opacity: 0, duration: 0.8, ease: "expo.out", stagger: 0.08, scrollTrigger: { trigger: group, start: "top 85%", once: true } });
    });

    for (const el of root.querySelectorAll<HTMLElement>('[data-w="aurora"]')) {
      ScrollTrigger.create({ trigger: el, start: "top bottom", end: "bottom top", onToggle: (self) => { el.dataset.paused = self.isActive ? "" : "1"; if (self.isActive) delete el.dataset.paused; } });
    }
  }, root);

  let stopped = false;
  if (finePointer) {
    import("./motion-pointer")
      .then((pointer) => {
        if (!stopped) ctx.add(() => pointer.armPointerEffects(gsap, root, listen));
      })
      .catch(() => undefined);
  }

  return () => {
    stopped = true;
    off.splice(0).forEach((fn) => fn());
    ctx.revert();
    restore.splice(0).forEach((fn) => fn());
    gsap.ticker.remove(tick);
    lenis.destroy();
    delete document.documentElement.dataset.smooth;
  };
}
