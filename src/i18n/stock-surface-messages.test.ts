import { expect, it } from "vitest";
import { getCompanyTabsMessages } from "./company-tabs-messages";
import { getStocksFilterMessages } from "./stocks-filter-messages";

type Tree = { [key: string]: string | Tree };
const leaves = (tree: Tree, prefix = ""): [string, string][] => Object.entries(tree).flatMap(([key, value]) => (typeof value === "string" ? [[prefix + key, value] as [string, string]] : leaves(value, `${prefix}${key}.`)));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

it.each([["company tabs", getCompanyTabsMessages], ["stocks filters", getStocksFilterMessages]] as const)("keeps %s copy in step between EN and SK", (_, get) => {
  const en = leaves(get("en"));
  const sk = new Map(leaves(get("sk")));
  expect([...sk.keys()]).toEqual(en.map(([key]) => key));
  for (const [key, value] of en) {
    expect(sk.get(key), key).not.toBe(value);
    expect(placeholders(sk.get(key)!), key).toEqual(placeholders(value));
    for (const text of [value, sk.get(key)!]) expect(text, key).not.toMatch(/[–—]|\b(buy|sell|recommend|kúpiť|predať|odporúč)/i);
  }
});
