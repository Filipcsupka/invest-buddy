import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import type { InsiderEvent } from "@/db/insiders";
import type { Viewer } from "@/viewer/viewer";

const insiderEvents = vi.fn<(ticker?: string) => Promise<InsiderEvent[]>>();
vi.mock("@/db/insiders", () => ({ insiderEvents: (ticker?: string) => insiderEvents(ticker) }));
const { FilingsSection, companyFilings } = await import("./filings-section");

const event: InsiderEvent = { accession: "0000000001-26-000001", lineNo: 1, ticker: "NVDA", ownerName: "Jane Doe", reportingOwners: [], isDirector: true, isOfficer: false, isTenPercentOwner: false, isOther: false, transactionDate: "2026-10-02", filedAt: "2026-10-03", code: "S", shares: 100, value: 1000, secUrl: "https://www.sec.gov/Archives/edgar/data/1/000000000126000001/" };
const owner: Viewer = { tier: "admin", preview: false, owner: true, userId: "1" };
const plus: Viewer = { tier: "paid", preview: false, userId: "2", plan: "plus" };
const free: Viewer = { tier: "free", preview: false, userId: "3", plan: "free" };
const anonymous: Viewer = { tier: "free", preview: false };

afterEach(() => { vi.unstubAllEnvs(); insiderEvents.mockReset(); });

it("reads filings only for viewers of the stock area, as the insiders page does", async () => {
  insiderEvents.mockResolvedValue([event]);
  vi.stubEnv("DATA_MODE", "db");
  for (const markets of ["on", "off"]) {
    vi.stubEnv("MARKETS_VIEWS", markets);
    for (const viewer of [free, anonymous]) expect(await companyFilings("NVDA", viewer)).toBeNull();
    expect(insiderEvents).not.toHaveBeenCalled();
    for (const viewer of [owner, plus]) expect(await companyFilings("NVDA", viewer)).toEqual([event]);
    insiderEvents.mockClear();
  }
  vi.stubEnv("INSIDERS_PAGE", "off");
  expect(await companyFilings("NVDA", owner)).toBeNull();
  expect(insiderEvents).not.toHaveBeenCalled();
});

it("returns no stored filing in fixture mode, whoever asks", async () => {
  insiderEvents.mockResolvedValue([event]);
  vi.stubEnv("DATA_MODE", "fixture");
  vi.stubEnv("MARKETS_VIEWS", "off");
  for (const privateUse of ["off", "on"]) {
    vi.stubEnv("EODHD_PRIVATE_USE", privateUse);
    for (const viewer of [anonymous, free, plus, owner]) expect(await companyFilings("NVDA", viewer) ?? []).toEqual([]);
  }
  expect(insiderEvents).not.toHaveBeenCalled();
});

it.each(["en", "sk"] as const)("lists the filings with SEC links and says so when there are none (%s)", (locale) => {
  const html = renderToStaticMarkup(<FilingsSection locale={locale} ticker="NVDA" events={[event]} viewer={plus} />);
  expect(html).toContain('id="filings"');
  expect(html).toContain("Jane Doe");
  expect(html).toContain(`href="${event.secUrl}"`);
  expect(renderToStaticMarkup(<FilingsSection locale={locale} ticker="NVDA" events={[]} viewer={plus} />)).toContain(locale === "en" ? "There are no Form 4 transactions to show yet" : "Zatiaľ tu nie sú žiadne transakcie z hlásení Form 4");
});
