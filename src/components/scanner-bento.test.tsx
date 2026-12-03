import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ScannerBento } from "./scanner-bento";
import { stateOrder } from "@/i18n/rules";
import type { ScannerState } from "@/app/[locale]/(app)/scanner/filters";

describe("ScannerBento", () => {
  const counts = { setup: 3, drawdown: 1, watch: 2, wait: 1, ignore: 0, broken: 1, insufficient: 0 };
  const labels = { setup: "Conditions met", drawdown: "Buy on drawdown", watch: "Watching", wait: "Waiting", ignore: "Not now", broken: "Criteria broken", insufficient: "Not enough data" };

  it("renders one named anchor per state with the right count and share", () => {
    const markup = renderToStaticMarkup(<ScannerBento locale="en" counts={counts} total={8} labels={labels} href={(state: ScannerState) => `/en/scanner?state=${state}#scanner-group-${state}`} />);
    expect(markup).toContain('aria-label="Tickers by rule state"');
    for (const state of [...stateOrder, "drawdown" as const]) {
      expect(markup).toContain(`href="/en/scanner?state=${state}#scanner-group-${state}"`);
      expect(markup).toContain(`aria-label="Show ${counts[state]} ${counts[state] === 1 ? "ticker" : "tickers"} in ${labels[state]}"`);
    }
    expect(markup).toContain('style="width:37.5%"');
    expect(markup).toContain('style="width:0%"');
  });

  it("uses Slovak labels and range copy", () => {
    const markup = renderToStaticMarkup(<ScannerBento locale="sk" counts={counts} total={8} labels={{ ...labels, setup: "Podmienky splnené", drawdown: "Nákup pri prepade" }} href={(state: ScannerState) => `/sk/scanner?state=${state}#scanner-group-${state}`} />);
    expect(markup).toContain('aria-label="Tickery podľa stavu pravidiel"');
    expect(markup).toContain('aria-label="Zobraziť 3 tickery v stave Podmienky splnené"');
    expect(markup).toContain('aria-label="Zobraziť 1 ticker v stave Nákup pri prepade"');
    expect(markup).toContain("Nedostatok vstupných údajov na hodnotenie");
  });
});
