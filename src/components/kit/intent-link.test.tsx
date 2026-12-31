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

it("starts over on every committed navigation, also when the page in between claimed nothing or only the query changed", () => {
  const claim = createPrefetchLedger();
  const commit = (url: string) => ({ url });
  const first = commit("/en/stocks");
  expect(claim(first, "/en/pricing")).toBe(true);
  expect(claim(first, "/en/pricing")).toBe(false);
  commit("/en/dashboard");
  const back = commit("/en/stocks");
  expect(claim(back, "/en/pricing")).toBe(true);
  expect(claim(back, "/en/pricing")).toBe(false);
  expect(claim(commit("/en/stocks?sort=name"), "/en/pricing")).toBe(true);
});
