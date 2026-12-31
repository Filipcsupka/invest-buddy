import { expect, it } from "vitest";
import { priceTone } from "./price-tone";

it("gives each price step its own tone and doubles the scale for 3 months", () => {
  expect(new Set([-37, -4, -20, 1, 40].map((value) => priceTone("1m", value))).size).toBe(5);
  expect(priceTone("1m", 0.4)).not.toBe(priceTone("1m", -4));
  expect(priceTone("3m", -60)).toBe(priceTone("1m", -37));
  expect(priceTone("3m", -37)).toBe(priceTone("1m", -20));
});
