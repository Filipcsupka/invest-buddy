import { DataTable } from "@/components/kit/data-table";
import { StateChip } from "@/components/kit/state-chip";
import { fill, formatCompact, formatNumber, getMessages, type Locale } from "@/i18n";
import { getHeatmapMessages } from "@/i18n/heatmap-messages";
import { stateOrder } from "@/i18n/rules";
import { sectorLabel } from "@/i18n/score-text";
import { layoutTreemap, type TreemapRow } from "./treemap";
import { sectorBand, sectorLabelWidth, sectorTier, stateTier, tickerTier } from "./treemap-labels";
import { getTreemapMessages } from "./treemap-messages";
import styles from "./sector-treemap.module.css";

const round = (value: number) => Math.round(value * 10) / 10;

const usable = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function SectorTreemap({ locale, rows, sizing = "marketCap" }: { locale: Locale; rows: readonly TreemapRow[]; sizing?: "marketCap" | "revenue" | "equal" }) {
  const revenues = new Map(sizing === "revenue" ? rows.flatMap((row) => (usable(row.revenue) ? [[row.ticker, row.revenue] as const] : [])) : []);
  const byRevenue = revenues.size > 0;
  const equal = sizing === "equal" || (sizing === "revenue" && !byRevenue);
  const messages = getTreemapMessages(locale);
  const revenueCopy = getHeatmapMessages(locale).treemapRevenue;
  const copy = equal ? { ...messages, ...messages.equal } : byRevenue ? { ...messages, mapLabel: revenueCopy.mapLabel, legend: revenueCopy.legend, tableLabel: revenueCopy.tableLabel } : messages;
  const states = getMessages(locale).states;
  const medianRevenue = byRevenue ? median([...revenues.values()]) : 0;
  const layout = layoutTreemap(equal ? rows.map((row) => ({ ...row, marketCap: 1 })) : byRevenue ? rows.map((row) => ({ ...row, marketCap: revenues.get(row.ticker) ?? medianRevenue })) : rows);
  const withoutRevenue = byRevenue ? rows.length - revenues.size : 0;
  const tileTitle = (tile: { ticker: string; name: string; state: TreemapRow["state"]; marketCap: number }) => {
    const base = { ticker: tile.ticker, name: tile.name, state: states[tile.state] };
    if (equal) return fill(copy.tile, base);
    if (!byRevenue) return fill(copy.tile, { ...base, cap: formatCompact(locale, tile.marketCap) });
    const revenue = revenues.get(tile.ticker);
    return revenue === undefined ? fill(revenueCopy.tileMissing, base) : fill(revenueCopy.tile, { ...base, revenue: formatCompact(locale, revenue) });
  };
  const { width, height, sectors, unsized } = layout;
  const tiles = sectors.flatMap((sector) => sector.tiles);
  const href = (ticker: string) => `/${locale}/company/${encodeURIComponent(ticker)}`;
  const left = (value: number) => `${round((value / width) * 100)}%`;
  const top = (value: number) => `${round((value / height) * 100)}%`;
  const present = new Set(rows.map((row) => row.state));
  const sizeText = (row: { ticker: string; marketCap: number | null }) => {
    const value = byRevenue ? revenues.get(row.ticker) : row.marketCap;
    return value ? formatCompact(locale, value) : copy.noMarketCap;
  };

  return (
    <div className={styles.wrap}>
      <ul className={styles.legend}>
        {stateOrder.filter((state) => present.has(state)).map((state) => (
          <li key={state} className={styles.legendItem}><span className={styles.swatch} data-state={state} aria-hidden="true" /><StateChip state={state} label={states[state]} size="sm" /></li>
        ))}
      </ul>
      <p className={styles.note}>{copy.legend}</p>
      {tiles.length === 0 ? <p className={styles.note}>{copy.empty}</p> : (
        <svg className={styles.map} role="group" aria-label={fill(copy.mapLabel, { n: formatNumber(locale, tiles.length), sectors: formatNumber(locale, sectors.length) })}>
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="none" width="100%" height="100%">
            {sectors.map((sector) => (
              <g key={sector.sector} role="group" aria-label={sectorLabel(locale, sector.sector)}>
                {sector.tiles.map((tile) => (
                  <a key={tile.ticker} href={href(tile.ticker)} className={styles.tile} data-state={tile.state}>
                    <title>{tileTitle(tile)}</title>
                    <rect x={round(tile.x)} y={round(tile.y)} width={round(tile.width)} height={round(tile.height)} />
                  </a>
                ))}
                <rect className={styles.outline} x={round(sector.x)} y={round(sector.y)} width={round(sector.width)} height={round(sector.height)} />
              </g>
            ))}
          </svg>
          <g className={styles.labels} aria-hidden="true">
            {sectors.map((sector) => {
              const name = sectorLabel(locale, sector.sector);
              const nameTier = sectorTier(sector, layout, name);
              return (
                <g key={sector.sector}>
                  {sector.tiles.map((tile) => {
                    const offset = nameTier !== null && tile.y === sector.y ? sectorBand : 0;
                    const symbolTier = tickerTier(tile, layout, tile.ticker, offset);
                    if (symbolTier === null) return null;
                    const labelTier = stateTier(tile, layout, states[tile.state], offset);
                    return (
                      <g key={tile.ticker} data-state={tile.state} data-tier={symbolTier}>
                        <text x={left(tile.x)} y={top(tile.y)} dx="7" dy={offset + 16}>{tile.ticker}</text>
                        {labelTier === null ? null : <text className={styles.state} data-tier={labelTier} x={left(tile.x)} y={top(tile.y)} dx="7" dy={offset + 31}>{states[tile.state]}</text>}
                      </g>
                    );
                  })}
                  {nameTier === null ? null : (
                    <svg data-tier={nameTier} x={left(sector.x)} y={top(sector.y)} width={round(sectorLabelWidth(name) + 3)} height={sectorBand + 1}>
                      <rect className={styles.sectorTag} x="3" y="3" width="100%" height={sectorBand - 2} />
                      <text className={styles.sectorName} x="8" y="16">{name}</text>
                    </svg>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      )}
      {withoutRevenue ? <p className={styles.note}>{fill(revenueCopy.missing, { n: formatNumber(locale, withoutRevenue) })}</p> : null}
      {unsized.length ? <p className={styles.note}>{fill(copy.unsized, { n: formatNumber(locale, unsized.length) })}</p> : null}
      {rows.length ? (
        <details className={styles.fallback}>
          <summary>{copy.table}</summary>
          <DataTable label={copy.tableLabel} density="compact" stickyFirst>
            <thead><tr><th scope="col">{copy.columns.ticker}</th><th scope="col">{copy.columns.name}</th><th scope="col">{copy.columns.sector}</th><th scope="col">{copy.columns.state}</th>{equal ? null : <th scope="col" className="num">{byRevenue ? revenueCopy.column : copy.columns.marketCap}</th>}</tr></thead>
            <tbody>
              {[...tiles, ...unsized].map((row) => (
                <tr key={row.ticker}>
                  <th scope="row"><a href={href(row.ticker)}>{row.ticker}</a></th>
                  <td>{row.name}</td>
                  <td>{sectorLabel(locale, row.sector)}</td>
                  <td>{states[row.state]}</td>
                  {equal ? null : <td className="num">{sizeText(row)}</td>}
                </tr>
              ))}
            </tbody>
          </DataTable>
        </details>
      ) : null}
    </div>
  );
}
