export type AssetClass = "stocks" | "etf";
export const ASSET_CLASSES: readonly AssetClass[] = ["stocks", "etf"];

export interface FlexCategory { assetCategory?: string; subCategory?: string }

const text = (raw: unknown) => {
  const value = String(raw ?? "").trim().toUpperCase();
  return value || undefined;
};

export function flexCategory(row: Record<string, unknown>): FlexCategory {
  const assetCategory = text(row.assetCategory);
  const subCategory = text(row.subCategory);
  return { ...(assetCategory ? { assetCategory } : {}), ...(subCategory ? { subCategory } : {}) };
}

export function assetClass(position: FlexCategory): AssetClass {
  return position.subCategory === "ETF" ? "etf" : "stocks";
}

export function flexCategories(rows: readonly Record<string, unknown>[]): Map<string, FlexCategory> {
  const out = new Map<string, FlexCategory>();
  for (const row of rows) {
    const symbol = String(row.symbol ?? "").trim().toUpperCase().replace(/\s+/g, ".");
    const category = flexCategory(row);
    if (symbol && Object.keys(category).length) out.set(symbol, { ...category, ...out.get(symbol) });
  }
  return out;
}

export function costReturnByClass(positions: readonly { symbol: string; valueEur: number; costEur: number }[], categories: Map<string, FlexCategory>): Partial<Record<AssetClass, number>> {
  const totals = new Map<AssetClass, { value: number; cost: number }>();
  for (const position of positions) {
    const key = assetClass(categories.get(position.symbol) ?? {});
    const sum = totals.get(key) ?? { value: 0, cost: 0 };
    sum.value += position.valueEur;
    sum.cost += position.costEur;
    totals.set(key, sum);
  }
  const out: Partial<Record<AssetClass, number>> = {};
  for (const [key, sum] of totals) if (sum.cost > 0) out[key] = Number(((sum.value / sum.cost - 1) * 100).toFixed(2));
  return out;
}

export interface ClassSummary { assetClass: AssetClass; sharePercent: number; count: number; costReturnPercent: number | null }

export function classSummaries(snapshot: { weights: readonly ({ weightPercent: number } & FlexCategory)[]; costReturnPercent?: Partial<Record<AssetClass, number>> }): ClassSummary[] {
  return ASSET_CLASSES.map((key) => {
    const held = snapshot.weights.filter((position) => position.weightPercent > 0 && assetClass(position) === key);
    const share = held.reduce((sum, position) => sum + position.weightPercent, 0);
    return { assetClass: key, sharePercent: Number(share.toFixed(2)), count: held.length, costReturnPercent: held.length ? snapshot.costReturnPercent?.[key] ?? null : null };
  });
}
