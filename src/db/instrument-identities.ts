import type pg from "pg";
import exchanges from "../data-providers/eodhd/fixtures/real/exchanges.json";

export interface InstrumentIdentity {
  ticker: string;
  eodhdCode: string | null;
  name: string;
  country: string | null;
  exchange: string | null;
  currency: string | null;
  isin: string | null;
  brokerSymbol?: string | null;
}

export function identityText(identity: InstrumentIdentity, locale: "en" | "sk"): string {
  return [identity.ticker, identity.name, identity.exchange, identity.currency, identity.isin ? `ISIN ${identity.isin}` : locale === "sk" ? "ISIN nie je k dispozícii" : "ISIN unavailable", identity.brokerSymbol ? `IBKR: ${identity.brokerSymbol}` : null].filter(Boolean).join(" · ");
}

export function unavailableIdentity(ticker: string, name: string): InstrumentIdentity {
  return { ticker, eodhdCode: null, name, country: null, exchange: null, currency: null, isin: null };
}

const exchangeNames = new Map(exchanges.response.map((exchange) => [exchange.Code, exchange.Name]));

export function exchangeDisplay(code: string | null, specific: string | null): string | null {
  if (code === "US") return specific?.trim() || "US";
  return code ? exchangeNames.get(code) ?? code : null;
}

export function identityFromRow(row: { ticker: string; instrument_name: string; code: string | null; symbol_name: string | null; country: string | null; exchange_code: string | null; specific_exchange: string | null; currency: string | null; isin: string | null }): InstrumentIdentity {
  return {
    ticker: row.ticker,
    eodhdCode: row.code,
    name: row.symbol_name || row.instrument_name,
    country: row.country,
    exchange: exchangeDisplay(row.exchange_code, row.specific_exchange),
    currency: row.currency,
    isin: row.isin,
  };
}

export async function resolveInstrumentIdentities(pool: Pick<pg.Pool, "query">, tickers: readonly string[]): Promise<Record<string, InstrumentIdentity>> {
  if (!tickers.length) return {};
  const result = await pool.query<{ ticker: string; instrument_name: string; code: string | null; symbol_name: string | null; country: string | null; exchange_code: string | null; specific_exchange: string | null; currency: string | null; isin: string | null }>(`SELECT i.ticker, i.name AS instrument_name, s.code, s.name AS symbol_name, s.country, s.exchange AS exchange_code, ids.exchange AS specific_exchange, s.currency, s.isin
    FROM instruments i
    LEFT JOIN instrument_ids ids ON ids.ticker=i.ticker AND ids.valid_to IS NULL
    LEFT JOIN LATERAL (SELECT code, name, country, exchange, currency, isin FROM symbols
      WHERE vendor_symbol=COALESCE(ids.vendor_symbols->>'eodhd', CASE WHEN i.ticker LIKE '%.%' THEN i.ticker ELSE i.ticker||'.US' END)
      LIMIT 1) s ON true
    WHERE i.ticker=ANY($1::text[])`, [[...new Set(tickers.map((ticker) => ticker.toUpperCase()))]]);
  return Object.fromEntries(result.rows.filter((row) => typeof row.instrument_name === "string").map((row) => [row.ticker, identityFromRow(row)]));
}

export async function matchBrokerPosition(pool: Pick<pg.Pool, "query">, isin: string | null, symbol: string): Promise<string> {
  if (isin) {
    const matches = await pool.query<{ ticker: string }>(`SELECT i.ticker FROM instruments i JOIN symbols s ON s.isin=$1 AND s.vendor_symbol=COALESCE(
      (SELECT ids.vendor_symbols->>'eodhd' FROM instrument_ids ids WHERE ids.ticker=i.ticker AND ids.valid_to IS NULL),
      CASE WHEN i.ticker LIKE '%.%' THEN i.ticker ELSE i.ticker||'.US' END) ORDER BY i.ticker LIMIT 2`, [isin]);
    if (matches.rows.length === 1) return matches.rows[0].ticker;
  }
  const direct = await pool.query<{ ticker: string }>("SELECT ticker FROM instruments WHERE ticker=$1 LIMIT 1", [symbol]);
  return direct.rows[0]?.ticker ?? symbol;
}
