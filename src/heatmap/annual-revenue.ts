import { latestAnnualRevenues } from "@/db/sec-revenue";

export async function annualRevenues(tickers: readonly string[], env: Record<string, string | undefined> = process.env): Promise<Map<string, number>> {
  if (env.DATA_MODE === "fixture") return new Map();
  return latestAnnualRevenues(tickers);
}
