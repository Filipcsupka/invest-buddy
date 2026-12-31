import type { gsap as Gsap } from "gsap";

type Listen = (target: HTMLElement, type: string, fn: (event: never) => void) => void;

function followWithSpotlight(gsap: typeof Gsap, root: HTMLElement, listen: Listen): void {
  const panel = root.querySelector<HTMLElement>('[data-w="spotlight"]');
  const glow = panel?.querySelector<HTMLElement>('[data-w="glow"]');
  if (panel && glow) {
    const x = gsap.quickTo(glow, "x", { duration: 0.6, ease: "power3.out" });
    const y = gsap.quickTo(glow, "y", { duration: 0.6, ease: "power3.out" });
    gsap.set(glow, { opacity: 0 });
    listen(panel, "pointerenter", () => gsap.to(glow, { opacity: 1, duration: 0.4 }));
    listen(panel, "pointerleave", () => gsap.to(glow, { opacity: 0, duration: 0.6 }));
    listen(panel, "pointermove", (event: PointerEvent) => {
      const box = panel.getBoundingClientRect();
      x(event.clientX - box.left - glow.offsetWidth / 2);
      y(event.clientY - box.top - glow.offsetHeight / 2);
    });
  }
}

function tiltTowardPointer(gsap: typeof Gsap, root: HTMLElement, listen: Listen): void {
  root.querySelectorAll<HTMLElement>('[data-w="tilt"]').forEach((card) => {
    const max = card.closest('[data-w="hero"]') ? 5 : 3;
    gsap.set(card, { transformPerspective: 900 });
    const rx = gsap.quickTo(card, "rotationX", { duration: 0.5, ease: "power3.out" });
    const ry = gsap.quickTo(card, "rotationY", { duration: 0.5, ease: "power3.out" });
    listen(card, "pointermove", (event: PointerEvent) => {
      const box = card.getBoundingClientRect();
      ry(((event.clientX - box.left) / box.width - 0.5) * 2 * max);
      rx(-((event.clientY - box.top) / box.height - 0.5) * 2 * max);
    });
    listen(card, "pointerleave", () => { rx(0); ry(0); });
  });
}

function pullPrimaryAction(gsap: typeof Gsap, root: HTMLElement, listen: Listen): void {
  root.querySelectorAll<HTMLElement>('[data-w="magnetic-inner"]').forEach((inner) => {
    const button = inner.closest<HTMLElement>("a, button");
    if (!button) return;
    const mx = gsap.quickTo(button, "x", { duration: 0.4, ease: "power3.out" });
    const my = gsap.quickTo(button, "y", { duration: 0.4, ease: "power3.out" });
    listen(button, "pointermove", (event: PointerEvent) => {
      const box = button.getBoundingClientRect();
      mx(gsap.utils.clamp(-12, 12, (event.clientX - box.left - box.width / 2) * 0.3));
      my(gsap.utils.clamp(-12, 12, (event.clientY - box.top - box.height / 2) * 0.3));
    });
    listen(button, "pointerleave", () => { gsap.to(button, { x: 0, y: 0, duration: 0.8, ease: "elastic.out(1, 0.45)" }); });
  });
}

export function armPointerEffects(gsap: typeof Gsap, root: HTMLElement, listen: Listen): void {
  followWithSpotlight(gsap, root, listen);
  tiltTowardPointer(gsap, root, listen);
  pullPrimaryAction(gsap, root, listen);
}
