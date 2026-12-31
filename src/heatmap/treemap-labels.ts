import type { TreemapLayout, TreemapRect } from "./treemap";

export const labelWidths = [300, 560, 900] as const;
const labelHeights = [512, 512, 640] as const;
export const sectorBand = 20;

export type LabelTier = 0 | 1 | 2;

function firstTier(rect: TreemapRect, layout: Pick<TreemapLayout, "width" | "height">, neededWidth: number, neededHeight: number): LabelTier | null {
  const tier = labelWidths.findIndex((width, index) => (rect.width / layout.width) * width >= neededWidth && (rect.height / layout.height) * labelHeights[index] >= neededHeight);
  return tier < 0 ? null : (tier as LabelTier);
}

export const sectorLabelWidth = (label: string) => label.length * 6.8 + 12;
export const sectorTier = (rect: TreemapRect, layout: TreemapLayout, label: string) => firstTier(rect, layout, sectorLabelWidth(label) + 4, sectorBand + 4);
export const tickerTier = (rect: TreemapRect, layout: TreemapLayout, ticker: string, offset: number) => firstTier(rect, layout, ticker.length * 8.6 + 12, offset + 20);
export const stateTier = (rect: TreemapRect, layout: TreemapLayout, state: string, offset: number) => firstTier(rect, layout, state.length * 6.4 + 12, offset + 36);
