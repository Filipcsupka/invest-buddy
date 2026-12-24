import { describe, expect, it } from "vitest";
import { currentSection } from "./current-section";

const sections = [{ id: "overview", top: -900 }, { id: "rules", top: -100 }, { id: "chart", top: 400 }, { id: "sources", top: 700 }];

describe("currentSection", () => {
  it("marks the last section that passed the reading line", () => {
    expect(currentSection(sections, 270)).toBe("rules");
    expect(currentSection(sections, 400)).toBe("chart");
  });
  it("marks the first section before any passed the line", () => {
    expect(currentSection([{ id: "overview", top: 500 }, { id: "rules", top: 900 }], 270)).toBe("overview");
  });
  it("marks the lowest section at the end of the page, where a short one cannot reach the line", () => {
    expect(currentSection(sections, 270, { target: "", height: 900 })).toBe("sources");
  });
  it("keeps the section a tab just opened at the end of the page while it is on screen", () => {
    expect(currentSection(sections, 270, { target: "chart", height: 900 })).toBe("chart");
    expect(currentSection(sections, 270, { target: "rules", height: 900 })).toBe("sources");
  });
  it("returns nothing without sections", () => {
    expect(currentSection([], 270)).toBeUndefined();
  });
});
