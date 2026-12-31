import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Methodology from "./page";

describe("dual score methodology", () => {
  it.each(["en", "sk"] as const)("shows the two groups, fixed denominators, coverage and overdue rules (%s)", async (locale) => {
    const html = renderToStaticMarkup(await Methodology({ params: Promise.resolve({ locale }) }));
    expect(html).toContain("6/10");
    expect(html).toContain("8/10");
    expect(html).toContain("5/10");
    expect(html).toContain(locale === "en" ? "Evidence coverage is shown separately" : "Dostupnosť údajov sa uvádza samostatne");
    expect(html).toContain(locale === "en" ? "Copying an old source does not renew a claim" : "Opätovným prevzatím starého zdroja sa platnosť údaja neobnoví");
    expect(html).toContain(locale === "en" ? "AI opinion awards no points" : "Názor AI neprináša žiadne body");
    expect(html).toContain(locale === "en" ? "volume accumulation proxy" : "akumulácia podľa objemu");
    expect(html).toContain(locale === "en" ? "confirmed quality drawdown entry" : "Potvrdený vstup po poklese");
    expect(html).not.toContain(locale === "en" ? "Guide score must reach" : "Celkové skóre musí dosiahnuť");
  });
});
