import { expect, it } from "vitest";
import { createPrefetchLedger } from "./intent-link";

it("allows one prefetch per address on a page, and a fresh one after the page changes", () => {
  const claim = createPrefetchLedger();
  expect(claim("/en/stocks", "/en/company/NVDA")).toBe(true);
  expect(claim("/en/stocks", "/en/company/NVDA")).toBe(false);
  expect(claim("/en/stocks", "/en/company/AMD")).toBe(true);
  expect(claim("/en/dashboard", "/en/company/NVDA")).toBe(true);
  expect(claim("/en/dashboard", "/en/company/NVDA")).toBe(false);
});
