import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { armPointerEffects } from "./motion-pointer";

type Handler = (event: { clientX: number; clientY: number }) => void;
const box = { left: 100, top: 50, width: 200, height: 100 };

function element(extra: Record<string, unknown> = {}) {
  return { getBoundingClientRect: () => box, offsetWidth: 40, offsetHeight: 20, closest: () => null, ...extra };
}

function setup({ heroCard = false } = {}) {
  const made = new Map<unknown, Map<string, ReturnType<typeof vi.fn>>>();
  const setter = (target: unknown, prop: string) => made.get(target)!.get(prop)!;
  const gsap = {
    quickTo: vi.fn((target: unknown, prop: string) => { const fn = vi.fn(); made.set(target, new Map([...(made.get(target) ?? []), [prop, fn]])); return fn; }),
    set: vi.fn(),
    to: vi.fn(),
    utils: { clamp: (min: number, max: number, value: number) => Math.min(max, Math.max(min, value)) },
  };
  const glow = element();
  const panel = element({ querySelector: () => glow });
  const card = element({ closest: (selector: string) => heroCard && selector === '[data-w="hero"]' ? {} : null });
  const button = element();
  const inner = element({ closest: () => button });
  const root = {
    querySelector: (selector: string) => selector === '[data-w="spotlight"]' ? panel : null,
    querySelectorAll: (selector: string) => selector === '[data-w="tilt"]' ? [card] : selector === '[data-w="magnetic-inner"]' ? [inner] : [],
  };
  const handlers = new Map<unknown, Map<string, Handler>>();
  const listen = (target: unknown, type: string, fn: Handler) => { handlers.set(target, new Map([...(handlers.get(target) ?? []), [type, fn]])); };
  armPointerEffects(gsap as never, root as never, listen as never);
  return { gsap, setter, handlers, panel, glow, card, button };
}

it("arms spotlight, tilt and magnetic listeners on their own elements", () => {
  const { handlers, panel, card, button, gsap, glow } = setup();
  expect([...handlers.get(panel)!.keys()].sort()).toEqual(["pointerenter", "pointerleave", "pointermove"]);
  expect([...handlers.get(card)!.keys()].sort()).toEqual(["pointerleave", "pointermove"]);
  expect([...handlers.get(button)!.keys()].sort()).toEqual(["pointerleave", "pointermove"]);
  expect(gsap.set).toHaveBeenCalledWith(glow, { opacity: 0 });
  expect(gsap.set).toHaveBeenCalledWith(card, { transformPerspective: 900 });
});

it("centres the glow under the pointer", () => {
  const { handlers, panel, glow, setter } = setup();
  handlers.get(panel)!.get("pointermove")!({ clientX: 200, clientY: 100 });
  expect(setter(glow, "x")).toHaveBeenLastCalledWith(80);
  expect(setter(glow, "y")).toHaveBeenLastCalledWith(40);
});

it.each([[false, 3], [true, 5]])("tilts a card by at most its limit (hero %s)", (heroCard, max) => {
  const { handlers, card, setter } = setup({ heroCard });
  handlers.get(card)!.get("pointermove")!({ clientX: 300, clientY: 50 });
  expect(setter(card, "rotationY")).toHaveBeenLastCalledWith(max);
  expect(setter(card, "rotationX")).toHaveBeenLastCalledWith(max);
  handlers.get(card)!.get("pointerleave")!({ clientX: 0, clientY: 0 });
  expect(setter(card, "rotationX")).toHaveBeenLastCalledWith(0);
  expect(setter(card, "rotationY")).toHaveBeenLastCalledWith(0);
});

it("keeps the magnetic pull within twelve pixels", () => {
  const { handlers, button, setter } = setup();
  handlers.get(button)!.get("pointermove")!({ clientX: 900, clientY: -900 });
  expect(setter(button, "x")).toHaveBeenLastCalledWith(12);
  expect(setter(button, "y")).toHaveBeenLastCalledWith(-12);
});

it("does nothing on a page without motion targets", () => {
  const gsap = { quickTo: vi.fn(), set: vi.fn(), to: vi.fn(), utils: { clamp: vi.fn() } };
  const listen = vi.fn();
  armPointerEffects(gsap as never, { querySelector: () => null, querySelectorAll: () => [] } as never, listen as never);
  expect(listen).not.toHaveBeenCalled();
  expect(gsap.quickTo).not.toHaveBeenCalled();
});

it("loads the pointer effects only for fine pointers and the engine only with IntersectionObserver", () => {
  const engine = readFileSync("src/components/welcome/motion-engine.ts", "utf8");
  expect(engine).not.toMatch(/^import .*motion-pointer/m);
  expect(engine).toMatch(/if \(finePointer\) \{\s*import\("\.\/motion-pointer"\)/);
  expect(engine).not.toMatch(/quickTo|pointermove/);
  const island = readFileSync("src/components/welcome/welcome-motion.tsx", "utf8");
  expect(island.indexOf('"IntersectionObserver" in window')).toBeGreaterThan(-1);
  expect(island.indexOf('"IntersectionObserver" in window')).toBeLessThan(island.indexOf('import("./motion-engine")'));
  expect(island).toMatch(/prefers-reduced-motion: reduce/);
  expect(island).toMatch(/requestIdleCallback/);
});
