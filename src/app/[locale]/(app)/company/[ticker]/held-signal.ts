import { cache } from "react";
import { currentSignals } from "@/data/held-signals";
import { latestPortfolio } from "@/data/store";

export const heldSignal = cache(async (ticker: string, asOf: string | null) => {
  const portfolio = await latestPortfolio();
  const held = portfolio?.weights.some((position) => position.weightPercent > 0 && position.symbol.toUpperCase() === ticker) ?? false;
  const signal = asOf ? (await currentSignals(asOf, [ticker], held ? [ticker] : []))[0] : undefined;
  return { held, signal };
});
