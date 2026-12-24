import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";
import type { StateKey } from "@/i18n/rules";

export type TreemapRow = { ticker: string; name: string; sector: string; marketCap: number | null; revenue?: number | null; state: StateKey };
export type TreemapRect = { x: number; y: number; width: number; height: number };
export type TreemapTile = TreemapRect & Omit<TreemapRow, "marketCap"> & { marketCap: number };
export type TreemapSector = TreemapRect & { sector: string; marketCap: number; tiles: TreemapTile[] };
export type TreemapLayout = { width: number; height: number; sectors: TreemapSector[]; unsized: TreemapRow[] };

type SizedRow = Omit<TreemapRow, "marketCap"> & { marketCap: number };
type Node = { sector: string; row?: SizedRow; children?: Node[] };

const isSized = (row: TreemapRow): row is SizedRow => row.marketCap !== null && Number.isFinite(row.marketCap) && row.marketCap > 0;

export function layoutTreemap(rows: readonly TreemapRow[], { width = 1000, height = 700 }: { width?: number; height?: number } = {}): TreemapLayout {
  const sized = rows.filter(isSized);
  const unsized = rows.filter((row) => !isSized(row));
  if (!sized.length) return { width, height, sectors: [], unsized };

  const groups = new Map<string, Node[]>();
  for (const row of sized) groups.set(row.sector, [...(groups.get(row.sector) ?? []), { sector: row.sector, row }]);
  const tree: Node = { sector: "", children: [...groups].map(([sector, children]) => ({ sector, children })) };
  const root = hierarchy(tree)
    .sum((node) => node.row?.marketCap ?? 0)
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0) || (a.data.row?.ticker ?? a.data.sector).localeCompare(b.data.row?.ticker ?? b.data.sector));
  const placed = treemap<Node>().tile(treemapSquarify).size([width, height])(root);
  const rect = (node: { x0: number; y0: number; x1: number; y1: number }): TreemapRect => ({ x: node.x0, y: node.y0, width: node.x1 - node.x0, height: node.y1 - node.y0 });

  return {
    width,
    height,
    unsized,
    sectors: (placed.children ?? []).map((sector) => ({
      ...rect(sector),
      sector: sector.data.sector,
      marketCap: sector.value ?? 0,
      tiles: (sector.children ?? []).flatMap((leaf) => (leaf.data.row ? [{ ...leaf.data.row, ...rect(leaf) }] : [])),
    })),
  };
}
