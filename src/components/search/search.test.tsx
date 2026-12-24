import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getSearchMessages } from "@/i18n/search-messages";
import { SearchDialog } from "./search-dialog";
import { SearchTrigger } from "./search-trigger";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }), useSearchParams: () => new URLSearchParams() }));

const tickers = [{ ticker: "NVDA", name: "NVIDIA Corporation", href: "/en/company/NVDA" }];
const pages = [{ name: "Methodology", href: "/en/methodology" }, { name: "Plans", href: "/en/pricing" }];
const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

describe.each(["en", "sk"] as const)("search markup (%s)", (locale) => {
  const labels = getSearchMessages(locale);

  it("connects the combobox to its listbox, groups and active option", () => {
    const html = renderToStaticMarkup(<SearchDialog tickers={tickers} pages={pages} labels={labels} onClose={() => undefined} />);
    const input = html.match(/<input[^>]*>/)![0];
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(attribute(input, "role")).toBe("combobox");
    expect(attribute(input, "aria-label")).toBe(labels.inputLabel);
    expect(attribute(input, "aria-expanded")).toBe("true");
    expect(ids).toContain(attribute(input, "aria-controls"));
    expect(ids).toContain(attribute(input, "aria-activedescendant"));
    expect(ids).toContain(attribute(html.match(/<div[^>]*role="group"[^>]*>/)![0], "aria-labelledby"));
    expect(html.match(/role="listbox"/g)).toHaveLength(1);
    expect(html.match(/role="option"/g)).toHaveLength(2);
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
  });
  it("names the dialog, every button and the status", () => {
    const html = renderToStaticMarkup(<SearchDialog tickers={tickers} pages={[]} labels={labels} onClose={() => undefined} />);
    expect(attribute(html.match(/<dialog[^>]*>/)![0], "aria-label")).toBe(labels.title);
    for (const button of html.match(/<button[^>]*>/g)!) expect(attribute(button, "aria-label")).toBeTruthy();
    expect(html).toMatch(new RegExp(`role="status"[^>]*>${labels.hint}`));
    expect(attribute(html.match(/<input[^>]*>/)![0], "aria-expanded")).toBe("false");
    expect(html).not.toContain("aria-activedescendant");
  });
  it("renders a labelled trigger without the dialog or the ticker list in shared HTML", () => {
    const html = renderToStaticMarkup(<SearchTrigger tickers={tickers} pages={pages} labels={labels} placement="side" />);
    const button = html.match(/<button[^>]*>/)![0];
    expect(attribute(button, "aria-label")).toBe(labels.open);
    expect(attribute(button, "aria-haspopup")).toBe("dialog");
    expect(attribute(button, "aria-expanded")).toBe("false");
    expect(attribute(button, "aria-keyshortcuts")).toBe("Meta+K Control+K /");
    expect(html).not.toContain("<dialog");
    expect(html).not.toContain("NVDA");
  });
});
