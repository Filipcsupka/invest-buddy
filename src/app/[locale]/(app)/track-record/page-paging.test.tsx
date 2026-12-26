import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/viewer/get-viewer", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/viewer/get-viewer")>(),
  getViewer: async () => ({ tier: "admin", preview: false, owner: true, userId: "owner" }),
}));
const history = vi.fn();
const order = vi.hoisted(() => ({ events: [] as string[] }));
vi.mock("@/db/track-record", () => ({ recordHistory: async () => { order.events.push("history:start"); await new Promise((resolve) => setTimeout(resolve, 10)); order.events.push("history:end"); return history(); } }));
vi.mock("@/db/record-benchmark", () => ({ recordBenchmark: async () => [] }));
vi.mock("@/data/store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/data/store")>(),
  instrumentUniverse: async () => { order.events.push("universe:start"); return new Array(36).fill({}); },
}));
import TrackRecord, { generateMetadata } from "./page";

const originalMode = process.env.DATA_MODE;
afterEach(() => { process.env.DATA_MODE = originalMode; history.mockReset(); order.events = []; });

const render = async (query: Record<string, string> = {}, locale = "en") => renderToStaticMarkup(await TrackRecord({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) }));
const signalRows = (html: string) => { const table = html.slice(html.indexOf('id="signals"')); return [...table.matchAll(/<th scope="row">(S\d{3})<\/th>/g)].map((match) => match[1]); };

describe("live signal list", () => {
  const win = { date: "2026-02-02", stock: 0.06, spy: 0.02, excess: 0.04 };
  const loss = { date: "2026-02-02", stock: -0.05, spy: 0.01, excess: -0.06 };
  const signals = Array.from({ length: 120 }, (_, index) => ({ id: 120 - index, ticker: `S${String(120 - index).padStart(3, "0")}`, asOf: "2026-01-05", source: "score", tier: "SETUP", state: "Setup met (>=18)", score: 19,
    windows: { 1: null, 5: null, 20: index === 119 ? loss : index % 2 ? win : null, 60: null } }));
  const record = { snapshotCount: 40, firstDate: "2026-01-02", lastDate: "2026-03-02", buySignalCount: 120, worst: [{ id: 1, ticker: "S001", asOf: "2026-01-05", window: 20, stock: -0.05, excess: -0.06 }], hit20: { hits: 59, n: 60, rate: 59 / 60 }, signals };

  it("shows fifty signals a page in stored order and reaches every signal", async () => {
    process.env.DATA_MODE = "db";
    history.mockResolvedValue(record);
    const pages = [await render(), await render({ page: "2" }), await render({ page: "3" })];
    expect(pages.map((html) => signalRows(html).length)).toEqual([50, 50, 20]);
    expect(pages.flatMap(signalRows)).toEqual(signals.map((signal) => signal.ticker));
    expect(pages[0]).toContain("Page 1 of 3");
    expect(pages[0]).toContain('href="/en/track-record?page=2#signals"');
    expect(pages[0]).not.toContain("Previous page");
    expect(pages[1]).toContain('href="/en/track-record#signals"');
    expect(pages[1]).toContain('href="/en/track-record?page=3#signals"');
    expect(pages[2]).not.toContain("Next page");
  });

  it("keeps pending and losing results on the page they belong to", async () => {
    process.env.DATA_MODE = "db";
    history.mockResolvedValue(record);
    const last = await render({ page: "3" });
    expect(signalRows(last).at(-1)).toBe("S001");
    expect(last.slice(last.indexOf('id="signals"'))).toContain("vs SPY -6.0%");
    const firstPage = await render();
    expect(firstPage.slice(firstPage.indexOf('id="signals"'))).toContain("Pending");
  });

  it("keeps the aggregates of the whole record on every page", async () => {
    process.env.DATA_MODE = "db";
    history.mockResolvedValue(record);
    const head = (html: string) => html.slice(0, html.indexOf('id="signals"')).replace(/id="[^"]*"|aria-[a-z]+="[^"]*"|for="[^"]*"/g, "");
    const firstPage = await render();
    expect(head(await render({ page: "3" }))).toBe(head(firstPage));
    expect(firstPage).toContain("Signals: 120.");
    expect(firstPage).toContain("across 60 measured");
    expect(firstPage).toContain("Weakest outcomes");
    expect(firstPage).toContain("By period");
  });

  it("falls back to a valid page for unusable page values", async () => {
    process.env.DATA_MODE = "db";
    history.mockResolvedValue(record);
    expect(signalRows(await render({ page: "999" }))).toEqual(signalRows(await render({ page: "3" })));
    for (const page of ["0", "-1", "abc", "1.5", ""]) expect(signalRows(await render({ page })), page).toEqual(signalRows(await render()));
  });

  it("shows no pager for a short list and in Slovak uses the Slovak page words", async () => {
    process.env.DATA_MODE = "db";
    history.mockResolvedValue({ ...record, signals: signals.slice(0, 50) });
    expect(await render()).not.toContain("Page 1 of");
    history.mockResolvedValue(record);
    const sk = await render({ page: "2" }, "sk");
    expect(sk).toContain("Strana 2 z 3");
    expect(sk).toContain('href="/sk/track-record?page=3#signals"');
  });

  it("reads the universe while the history read is still running", async () => {
    process.env.DATA_MODE = "db";
    history.mockResolvedValue(record);
    await render();
    expect(order.events.indexOf("universe:start")).toBeLessThan(order.events.indexOf("history:end"));
  });
});

describe("sample snapshots", () => {
  const dates = (html: string) => [...html.matchAll(/href="\/en\/track-record\?date=(\d{4}-\d{2}-\d{2})#log"/g)].map((match) => match[1]);
  const tables = (html: string) => html.match(/<table class="screen/g)?.length ?? 0;
  const kpis = (html: string) => html.slice(html.indexOf('class="kpi-row'), html.indexOf('id="log"'));

  it("renders one snapshot table and links every other snapshot", async () => {
    process.env.DATA_MODE = "fixture";
    const html = await render();
    expect(tables(html)).toBe(1);
    expect(dates(html)).toHaveLength(2);
    expect(html.match(/<details[^>]*class="disclosure-block snapshot rp-snapshot"[^>]*open/g)).toHaveLength(1);
    expect(Buffer.byteLength(html)).toBeLessThan(140_000);
  });

  it("opens the requested snapshot and keeps the others one link away", async () => {
    process.env.DATA_MODE = "fixture";
    const newest = await render();
    const [older, oldest] = dates(newest);
    const html = await render({ date: oldest });
    expect(tables(html)).toBe(1);
    expect(dates(html)).toHaveLength(2);
    expect(dates(html)).toContain(older);
    expect(dates(html)).not.toContain(oldest);
    expect(new Set([...dates(newest), ...dates(html)]).size).toBe(3);
    expect(kpis(html).replace(/id="[^"]*"/g, "")).toBe(kpis(newest).replace(/id="[^"]*"/g, ""));
  });

  it("falls back to the newest snapshot for an unknown date", async () => {
    process.env.DATA_MODE = "fixture";
    const newest = await render();
    for (const date of ["2020-01-01", "nope", ""]) expect(dates(await render({ date })), date).toEqual(dates(newest));
  });

  it("keeps the Slovak snapshot links in Slovak", async () => {
    process.env.DATA_MODE = "fixture";
    const html = await render({}, "sk");
    expect(html.match(/href="\/sk\/track-record\?date=\d{4}-\d{2}-\d{2}#log"/g)).toHaveLength(2);
    expect(html).not.toContain('href="/en/track-record?date=');
  });
});

it("marks query views noindex and leaves the plain page indexable", async () => {
  const params = Promise.resolve({ locale: "en" });
  expect((await generateMetadata({ params, searchParams: Promise.resolve({ page: "2" }) })).robots).toEqual({ index: false, follow: true });
  expect((await generateMetadata({ params, searchParams: Promise.resolve({}) })).robots).toBeUndefined();
  expect((await generateMetadata({ params })).robots).toBeUndefined();
});
