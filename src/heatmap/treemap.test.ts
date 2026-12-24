import { describe, expect, it } from "vitest";
import { layoutTreemap, type TreemapRect, type TreemapRow } from "./treemap";

const row = (ticker: string, sector: string, marketCap: number | null): TreemapRow => ({ ticker, name: `${ticker} Inc.`, sector, marketCap, state: "watch" });
const rows = Array.from({ length: 120 }, (_, i) => row(`T${i}`, `Sector ${i % 7}`, 1e9 * (1 + ((i * 37) % 101) ** 2)));
const area = (rect: TreemapRect) => rect.width * rect.height;
const inside = (inner: TreemapRect, outer: TreemapRect) => inner.x >= outer.x - 1e-6 && inner.y >= outer.y - 1e-6 && inner.x + inner.width <= outer.x + outer.width + 1e-6 && inner.y + inner.height <= outer.y + outer.height + 1e-6;
const overlap = (a: TreemapRect, b: TreemapRect) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

describe("layoutTreemap", () => {
  const layout = layoutTreemap(rows, { width: 1200, height: 680 });
  const tiles = layout.sectors.flatMap((sector) => sector.tiles);

  it("gives every tile and sector an area proportional to market cap", () => {
    const total = rows.reduce((sum, item) => sum + item.marketCap!, 0);
    const perUnit = (1200 * 680) / total;
    expect(tiles).toHaveLength(rows.length);
    for (const tile of tiles) expect(area(tile) / (tile.marketCap * perUnit)).toBeCloseTo(1, 6);
    for (const sector of layout.sectors) expect(area(sector) / (sector.marketCap * perUnit)).toBeCloseTo(1, 6);
  });
  it("keeps sectors inside the map and tiles inside their own sector", () => {
    for (const sector of layout.sectors) {
      expect(inside(sector, { x: 0, y: 0, width: 1200, height: 680 })).toBe(true);
      for (const tile of sector.tiles) {
        expect(tile.sector).toBe(sector.sector);
        expect(inside(tile, sector)).toBe(true);
      }
    }
  });
  it("never overlaps two tiles", () => {
    for (let i = 0; i < tiles.length; i += 1) for (let j = i + 1; j < tiles.length; j += 1) expect(overlap(tiles[i], tiles[j])).toBeLessThan(1e-6);
  });
  it("orders sectors and tiles by size and does not depend on the input order", () => {
    const caps = layout.sectors.map((sector) => sector.marketCap);
    expect(caps).toEqual([...caps].sort((a, b) => b - a));
    expect(layoutTreemap([...rows].reverse(), { width: 1200, height: 680 })).toEqual(layout);
  });
  it("sets rows without a usable market cap aside", () => {
    const mixed = layoutTreemap([row("A", "One", 5), row("B", "One", null), row("C", "Two", 0), row("D", "Two", Number.NaN), row("E", "Two", -1)]);
    expect(mixed.sectors.flatMap((sector) => sector.tiles.map((tile) => tile.ticker))).toEqual(["A"]);
    expect(mixed.unsized.map((item) => item.ticker)).toEqual(["B", "C", "D", "E"]);
    expect(layoutTreemap([]).sectors).toEqual([]);
  });
});
