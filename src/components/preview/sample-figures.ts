import type { InsiderEvent } from "@/db/insiders";
import type { SampleCompany } from "@/components/welcome/sample-data";

export const SAMPLE_INSIDER_TICKER = "NWND";
const filing = (lineNo: number, role: "officer" | "director", transactionDate: string, code: string, shares: number, value: number | null): Omit<InsiderEvent, "ownerName"> => ({
  accession: "sample", lineNo, ticker: SAMPLE_INSIDER_TICKER, reportingOwners: [], isDirector: role === "director", isOfficer: role === "officer", isTenPercentOwner: false, isOther: false,
  transactionDate, filedAt: transactionDate, code, shares, value, secUrl: null,
});
export const SAMPLE_FILINGS: readonly Omit<InsiderEvent, "ownerName">[] = [
  filing(1, "officer", "2025-08-06", "S", 4200, 518_700),
  filing(2, "director", "2025-08-04", "P", 1500, 181_350),
  filing(3, "officer", "2025-07-30", "M", 12_000, null),
  filing(4, "director", "2025-07-28", "A", 2600, null),
];

export const SAMPLE_NEWS: readonly { publishedAt: string; symbols: string[]; polarity: number }[] = [
  { publishedAt: "2025-08-08T12:35:00Z", symbols: ["NWND"], polarity: 0.42 },
  { publishedAt: "2025-08-08T09:10:00Z", symbols: ["BLFP", "ALPK"], polarity: 0.31 },
  { publishedAt: "2025-08-07T15:02:00Z", symbols: ["HBLS"], polarity: 0.05 },
  { publishedAt: "2025-08-07T07:48:00Z", symbols: ["SLTM"], polarity: -0.48 },
];

export const SAMPLE_TRADES: readonly { letter: string; chamber: "house" | "senate"; disclosed: string; traded: string; symbol: string; type: "purchase" | "sale"; owner: "self" | "spouse" | "joint"; amount: string; late: boolean }[] = [
  { letter: "A", chamber: "house", disclosed: "2025-08-07", traded: "2025-07-22", symbol: "NWND", type: "purchase", owner: "self", amount: "$1,001 - $15,000", late: false },
  { letter: "B", chamber: "senate", disclosed: "2025-08-05", traded: "2025-07-15", symbol: "HBLS", type: "purchase", owner: "spouse", amount: "$15,001 - $50,000", late: false },
  { letter: "A", chamber: "house", disclosed: "2025-08-01", traded: "2025-05-30", symbol: "SLTM", type: "sale", owner: "joint", amount: "$1,001 - $15,000", late: true },
  { letter: "C", chamber: "house", disclosed: "2025-07-29", traded: "2025-07-10", symbol: "BLFP", type: "purchase", owner: "self", amount: "$50,001 - $100,000", late: false },
];

export const SAMPLE_EVENT_TICKERS = ["NWND", "TDWR"] as const;
export const SAMPLE_EVENT_DATE = "2025-08-08";

export const SAMPLE_LIST_PRESET = "us-large-cap";
export const SAMPLE_LIST_DATE = "2025-08-08";
export const SAMPLE_LIST: readonly { ticker: string; sector: SampleCompany["sector"]; close: number; change1d: number; change5d: number; marketCap: number; dividendYield: number | null; avgVolume: number }[] = [
  { ticker: "NWND", sector: "chips", close: 123.5, change1d: 1.42, change5d: 3.8, marketCap: 1.84e11, dividendYield: 0.004, avgVolume: 38_400_000 },
  { ticker: "HBLS", sector: "software", close: 86.2, change1d: 0.35, change5d: -1.1, marketCap: 9.6e10, dividendYield: null, avgVolume: 12_700_000 },
  { ticker: "BLFP", sector: "payments", close: 54.75, change1d: -0.62, change5d: 0.9, marketCap: 6.1e10, dividendYield: 0.012, avgVolume: 9_300_000 },
  { ticker: "ALPK", sector: "networks", close: 41.1, change1d: 0.08, change5d: 2.4, marketCap: 3.3e10, dividendYield: 0.021, avgVolume: 6_800_000 },
  { ticker: "SLTM", sector: "energy", close: 29.4, change1d: -1.85, change5d: -4.2, marketCap: 1.7e10, dividendYield: 0.038, avgVolume: 5_100_000 },
];
