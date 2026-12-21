export const PATHS: string[];
export const LOCALES: string[];
export const BUDGET: { standardP50Ms: number; standardP95Ms: number; dashboardP50Ms: number; dashboardP95Ms: number; stocksP95Ms: number; htmlBytes: number; flightBytes: number; jsBytes: number; jsBytesByRoute: Record<string, number> };
export function urlList(base: string): string[];
export function percentile(values: number[], p: number): number | null;
export function summarize(samples: { status: number; ttfbMs: number; totalMs: number; htmlBytes: number }[]): {
  n: number;
  status: Record<string, number>;
  ttfbP50: number | null;
  ttfbP95: number | null;
  totalP50: number | null;
  totalP95: number | null;
  htmlBytesP95: number | null;
};
export interface ProbeResult {
  cold: { status: number; ttfbMs: number; totalMs: number; htmlBytes: number };
  warm: ReturnType<typeof summarize>;
  flightStatus: number;
  flightBytes: number;
  jsStatus: number;
  jsBytes: number;
  jsFiles: number;
}
export function probe(base: string, runs: number): Promise<Record<string, ProbeResult>>;
export function violations(results: Record<string, ProbeResult>, fixture?: boolean): string[];
