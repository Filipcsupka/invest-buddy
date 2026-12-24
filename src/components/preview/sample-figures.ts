import type { EtfAssetClass } from "@/db/etf";
import type { InsiderEvent } from "@/db/insiders";
import type { EtfBand } from "@/engine/etf-bands";
import type { IndexRatingBand, VolatilityRegimeLabel } from "@/markets/index-rating";
import type { SampleCompany } from "@/components/welcome/sample-data";

export type SampleFund = { name: string; mnemonic: string; exchange: string; percent: number; band: EtfBand; groups: number; incomplete: boolean; terPct: number; aumEurM: number; assetClass: EtfAssetClass; domicile: string; distribution: "acc" | "dist"; ucits: boolean };
export const SAMPLE_FUNDS: readonly SampleFund[] = [
  { name: "Harbor Lane World Equity UCITS ETF", mnemonic: "HLWE", exchange: "XETRA", percent: 86, band: "rulesMet", groups: 7, incomplete: false, terPct: 0.12, aumEurM: 4820, assetClass: "equity", domicile: "IE", distribution: "acc", ucits: true },
  { name: "Alder Peak Europe Equity UCITS ETF", mnemonic: "APEE", exchange: "XETRA", percent: 74, band: "mostlyMet", groups: 7, incomplete: false, terPct: 0.15, aumEurM: 1260, assetClass: "equity", domicile: "LU", distribution: "dist", ucits: true },
  { name: "Cedar Row Euro Government Bond UCITS ETF", mnemonic: "CREG", exchange: "XETRA", percent: 68, band: "mostlyMet", groups: 6, incomplete: true, terPct: 0.09, aumEurM: 2140, assetClass: "bond", domicile: "IE", distribution: "dist", ucits: true },
  { name: "Tidewater Emerging Markets UCITS ETF", mnemonic: "TDEM", exchange: "XETRA", percent: 52, band: "partlyMet", groups: 7, incomplete: false, terPct: 0.25, aumEurM: 310, assetClass: "equity", domicile: "IE", distribution: "acc", ucits: true },
  { name: "Bluefin Technology Sector UCITS ETF", mnemonic: "BLTS", exchange: "XETRA", percent: 34, band: "fewMet", groups: 5, incomplete: true, terPct: 0.45, aumEurM: 85, assetClass: "equity", domicile: "IE", distribution: "acc", ucits: true },
];
export const SAMPLE_FUND_GROUPS = 7;

export type SampleIndex = { name: string; code: string; currency: string; band: IndexRatingBand | null; regime: VolatilityRegimeLabel | null; score: number | null; coveragePct: number | null; last: number; d1: number; m1: number; ytd: number; y1: number };
export const SAMPLE_INDICES: readonly SampleIndex[] = [
  { name: "Northwind 500", code: "NW500", currency: "USD", band: "constructive", regime: null, score: 71, coveragePct: 96, last: 5482.3, d1: 0.0042, m1: 0.021, ytd: 0.087, y1: 0.142 },
  { name: "Alder Europe 300", code: "AE300", currency: "EUR", band: "mixed", regime: null, score: 58, coveragePct: 91, last: 612.48, d1: -0.0018, m1: 0.006, ytd: 0.041, y1: 0.073 },
  { name: "Cedar Asia 200", code: "CA200", currency: "USD", band: "weakening", regime: null, score: 41, coveragePct: 84, last: 1934.1, d1: -0.0065, m1: -0.032, ytd: -0.012, y1: 0.018 },
  { name: "Harbor Volatility", code: "HVOL", currency: "USD", band: null, regime: "normal", score: null, coveragePct: null, last: 16.4, d1: 0.031, m1: -0.084, ytd: 0.052, y1: -0.11 },
];

export type SampleYield = { tenor: string; rate: number; weekAgo: number; monthAgo: number };
export const SAMPLE_YIELDS: readonly SampleYield[] = [
  { tenor: "3M", rate: 4.31, weekAgo: 4.32, monthAgo: 4.36 },
  { tenor: "2Y", rate: 3.94, weekAgo: 3.9, monthAgo: 4.02 },
  { tenor: "5Y", rate: 3.98, weekAgo: 3.95, monthAgo: 4.01 },
  { tenor: "10Y", rate: 4.27, weekAgo: 4.22, monthAgo: 4.24 },
  { tenor: "30Y", rate: 4.82, weekAgo: 4.79, monthAgo: 4.74 },
];
export const SAMPLE_POLICY_RATE = 4.33;

export const SAMPLE_EARNINGS: readonly { ticker: string; date: string; session: "pre" | "post" }[] = [
  { ticker: "NWND", date: "2025-08-12", session: "post" },
  { ticker: "HBLS", date: "2025-08-13", session: "pre" },
  { ticker: "BLFP", date: "2025-08-14", session: "post" },
  { ticker: "CDRB", date: "2025-08-19", session: "pre" },
];
export const SAMPLE_RELEASES: readonly { kind: "CPI" | "PPI" | "NFP" | "FOMC"; date: string }[] = [
  { kind: "CPI", date: "2025-08-12" },
  { kind: "PPI", date: "2025-08-14" },
  { kind: "NFP", date: "2025-09-05" },
  { kind: "FOMC", date: "2025-09-17" },
];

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
