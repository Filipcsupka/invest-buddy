import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { tickerDecision } from "@/engine/ticker-decision";
import { DecisionPanel } from "./decision-panel";

it.each(["en", "sk"] as const)("prints a %s decision bullet label once", (locale) => {
  const decision = tickerDecision(null, null, false);
  decision.trend.checks = [];
  decision.drawdown.checks = [{ id: "data-strength", state: "not-met" }];
  const name = locale === "sk" ? "Údaje o firme aspoň 6/10" : "Company data at least 6/10";
  const html = renderToStaticMarkup(<DecisionPanel locale={locale} decision={decision} drawdownRows={[{ id: "data-strength", name, value: "3/10", word: "Not met" }]} />);
  expect(html).toContain(`${name}: ${locale === "sk" ? "Nesplnené" : "Not met"} (3/10)`);
  expect(html.split(name)).toHaveLength(2);
});
