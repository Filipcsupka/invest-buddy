import type { OHLCV } from "../engine";

export interface SplitAction { actionDate: string; ratio: number }

export function splitAdjustedBars<T extends OHLCV>(bars: T[], actions: SplitAction[]): T[] {
  if (bars.length < 2 || actions.length === 0) return bars;
  const applicable = actions.filter((action) => Number.isFinite(action.ratio) && action.ratio > 0 && action.ratio !== 1).filter((action) => {
    const after = bars.findIndex((bar) => bar.date >= action.actionDate);
    if (after < 1) return false;
    const observed = bars[after - 1].close / bars[after].close;
    return Math.abs(Math.log(observed / action.ratio)) < Math.abs(Math.log(action.ratio)) / 2;
  });
  if (!applicable.length) return bars;
  return bars.map((bar) => {
    const factor = applicable.filter((action) => action.actionDate > bar.date).reduce((value, action) => value * action.ratio, 1);
    return factor === 1 ? bar : { ...bar, open: bar.open / factor, high: bar.high / factor, low: bar.low / factor, close: bar.close / factor, volume: bar.volume * factor };
  });
}
