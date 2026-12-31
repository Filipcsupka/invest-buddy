import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import type { OHLCV } from "@/engine";
import type { HoverPoint } from "./chart-hover";

const captured = vi.hoisted(() => ({ points: [] as readonly HoverPoint[] }));
vi.mock("./chart-hover", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./chart-hover")>()),
  ChartHover: ({ points }: { points: readonly HoverPoint[] }) => { captured.points = points; return null; },
}));
import { Chart } from "./chart";
import { pointX } from "./chart-hover";

const labels = { name: "NVDA", aria: "{name} {count} {first} {last}", close: "Close", ma50: "MA50", ma200: "MA200", dip: "Dip", last: "{value}" };
const day = (index: number) => new Date(Date.UTC(2026, 0, 1) + index * 86_400_000).toISOString().slice(0, 10);
const bars = (count: number): OHLCV[] => Array.from({ length: count }, (_, index) => {
  const close = 100 + index * 0.25;
  return { date: day(index), open: close, high: close + 1, low: close - 1, close, volume: 1000 };
});

beforeEach(() => { captured.points = []; });

it("sends one compact point per plotted session with the pointer endpoints inside the plot", () => {
  renderToStaticMarkup(<Chart bars={bars(260)} locale="en" labels={labels} />);
  expect(captured.points).toHaveLength(100);
  const first = captured.points[0]!;
  const last = captured.points.at(-1)!;
  expect(first).toHaveLength(4);
  expect(last).toHaveLength(5);
  expect(first[1]).toBe("10 Jun 2026");
  expect(last[1]).toBe(new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date("2026-09-17T00:00:00Z")));
  expect(last[2]).toBe("164.75");
  for (const point of captured.points) {
    expect(point[0]).toBeGreaterThanOrEqual(0);
    expect(point[0]).toBeLessThanOrEqual(100);
    expect(Number(point[0].toFixed(2))).toBe(point[0]);
  }
  expect(first[0]).toBeGreaterThan(last[0]);
  expect(pointX(0, captured.points.length)).toBe(0);
  expect(pointX(captured.points.length - 1, captured.points.length)).toBe(100);
  expect(pointX(0, 1)).toBe(0);
});

it("drops absent averages from the point instead of sending nulls", () => {
  renderToStaticMarkup(<Chart bars={bars(60)} locale="en" labels={labels} />);
  expect(captured.points).toHaveLength(60);
  expect(captured.points[0]).toHaveLength(3);
  expect(captured.points[48]).toHaveLength(3);
  expect(captured.points[49]).toHaveLength(4);
  expect(captured.points.at(-1)).toHaveLength(4);
  renderToStaticMarkup(<Chart bars={bars(260)} locale="en" labels={labels} averages={false} />);
  expect(captured.points.every((point) => point.length === 3)).toBe(true);
  expect(JSON.stringify(captured.points)).not.toContain("null");
});

it("formats Slovak point values with a decimal comma", () => {
  renderToStaticMarkup(<Chart bars={bars(260)} locale="sk" labels={labels} />);
  const last = captured.points.at(-1)!;
  expect(last[1]).toBe("17. 9. 2026");
  expect(last[2]).toBe("164,75");
  expect(last[3]).toMatch(/^\d+,\d{2}$/);
  expect(last[4]).toMatch(/^\d+,\d{2}$/);
});
