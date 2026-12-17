import pg from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildJudgeInput, collectEvidence, MAX_EVIDENCE_PER_SYMBOL, pickSymbols, shapeSymbol, signalInputFor, signalsFor } from "./judge-input";
import { baselineSchema } from "./portfolio-baseline";
import { sampleBaseline } from "../ideas/fixtures";
import { SIGNAL_RULES } from "../engine/signals";
import { trimmedAudit } from "../data/audit-sql";

const bars = Array.from({ length: 30 }, (_, i) => ({ date: `2026-09-${String(i + 1).padStart(2, "0")}`, close: 100 + i, high: 101 + i }));
const audit = (state: string, total: number, extra: object = {}) => ({ ticker: "X", asOf: "2026-10-05", technical: 8, fundamentals: 7, macro: 3, total, state, pullbackInUptrend: false, invalidReasons: [], inputs: { bars }, ruleHits: [{ id: "above_ma", matched: true }, { id: "dip", matched: false }], ...extra });
const row = (ticker: string, state: string, total: number, extra: object = {}) => ({ ticker, name: ticker, sector: "AI", tier: 1, audit: audit(state, total, { ticker, ...extra }) }) as never;
const c = (field: string, over: object = {}) => ({ symbol: "X", field, value: true, agreement: "agree", verified: true, reason: "r", carried_from: null, evidence_refs: [{ url: `https://sec.gov/${field}`, publishedAt: "2026-10-01", quote: "q" }], ...over }) as never;

afterEach(() => vi.unstubAllEnvs());

describe("judge input", () => {
  it.skipIf(!process.env.TEST_DATABASE_URL)("keeps the requested audit and peer sector data while omitting peer audits", async () => {
    const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
    await client.connect();
    try {
      await client.query("BEGIN");
      await client.query("INSERT INTO instruments (ticker,name,sector,tier,source) VALUES ('JIPERF1','Requested company','Semiconductors',1,'guide'),('JIPERF2','Sector peer','Semiconductors',2,'guide'),('JIPERF3','Other peer','Energy',3,'guide')");
      await client.query("INSERT INTO universe_membership (ticker,list,tier,valid_from,reason,criteria_version,added_by) SELECT ticker,'core',tier,'2099-01-01','test','test','test' FROM instruments WHERE ticker = ANY($1::text[])", [["JIPERF1", "JIPERF2", "JIPERF3"]]);
      for (const [ticker, state, total, day] of [["JIPERF1", "Wait", 13, "2099-01-10"], ["JIPERF1", "Watch", 16, "2099-01-12"], ["JIPERF2", "Watch", 17, "2099-01-12"], ["JIPERF3", "Watch", 15, "2099-01-12"]] as const) {
        await client.query("INSERT INTO score_results (ticker,as_of,technical,fundamentals,macro,total,state,audit) VALUES ($1,$2,8,7,1,$3,$4,$5::jsonb)", [ticker, day, total, state, JSON.stringify(audit(state, total, { ticker, asOf: day }))]);
      }
      let scoredRows: { ticker: string; name: string; sector: string; tier: number; audit: object | null }[] = [];
      const pool = { query: async (sql: string, args?: unknown[]) => {
        const result = await client.query(sql, args);
        if (sql.includes("FROM score_results s")) scoredRows = result.rows;
        return result;
      } };
      const input = await buildJudgeInput(pool as never, "2099-01-12", new Date("2099-01-12T20:00:00Z"), 1, ["jiperf1"], true);
      const expected = await client.query(`SELECT ${trimmedAudit("audit", 0)} AS audit FROM score_results WHERE ticker='JIPERF1' ORDER BY as_of DESC LIMIT 1`);
      expect(scoredRows).toHaveLength(3);
      expect(scoredRows.find((r) => r.ticker === "JIPERF1")).toEqual({ ticker: "JIPERF1", name: "Requested company", sector: "Semiconductors", tier: 1, audit: expected.rows[0].audit });
      expect(scoredRows.filter((r) => r.ticker !== "JIPERF1")).toEqual([
        { ticker: "JIPERF2", name: "Sector peer", sector: "Semiconductors", tier: 2, audit: null },
        { ticker: "JIPERF3", name: "Other peer", sector: "Energy", tier: 3, audit: null },
      ]);
      expect(input.symbols.map((s) => [s.symbol, s.score.total, s.sector])).toEqual([["JIPERF1", 16, "Semiconductors"]]);
    } finally {
      try { await client.query("ROLLBACK"); } finally { await client.end(); }
    }
  });
  it("preserves missing evidence through the score to signal handoff", () => {
    const ruleHits = [{ id: "revenue-acceleration", points: 4, matched: true }, { id: "earnings", points: 3, matched: false, unknown: true }];
    const shaped = shapeSymbol(row("X", "Watch", 4, { evidencedMax: 19, ruleHits }), [], null, 0, null);
    expect(signalInputFor(shaped).score.evidencedMax).toBe(19);
    const legacy = shapeSymbol(row("X", "Watch", 4, { ruleHits }), [], null, 0, null);
    expect(signalInputFor(legacy).score.evidencedMax).toBe(4);
  });
  it("sends held names, names with an earlier idea and Setup or Watch names only", () => {
    const rows = [row("A", "Setup met (>=18)", 19), row("B", "Ignore", 5), row("C", "Wait", 13), row("D", "Watch", 16), row("E", "Ignore", 4), row("F", "Criteria broken", 0)];
    expect(pickSymbols(rows, new Set(["E"]), new Set(["F"])).map((r) => r.ticker)).toEqual(["E", "A", "D", "F"]);
  });
  it("includes a reviewed discovery name in the gated judge input even when its first score is Wait", () => {
    const rows = [row("A", "Setup met (>=18)", 19), row("NEW", "Wait", 13), row("B", "Watch", 16)];
    expect(pickSymbols(rows, new Set(), new Set(), 2, new Set(["NEW"])).map((r) => r.ticker)).toEqual(["NEW", "A"]);
  });
  it("includes a drawdown candidate even when its score is Ignore", () => {
    const rows = [row("A", "Setup met (>=18)", 19), row("DROP", "Ignore", 5), row("B", "Watch", 16)];
    expect(pickSymbols(rows, new Set(), new Set(), 2, new Set(), new Set(["DROP"])).map((item) => item.ticker)).toEqual(["DROP", "A"]);
  });
  it("flags carried fields and keeps evidence urls of the symbol", () => {
    const s = shapeSymbol(row("X", "Watch", 16, { expiredFields: ["epsBeat"] }), [c("epsBeat", { carried_from: "2026-09-23", value: null }), c("guidanceRaised")], { ...sampleBaseline, positions: [{ symbol: "X", valueEur: 300 }] }, 1200, null, new Set(["https://sec.gov/epsBeat", "https://sec.gov/guidanceRaised"]));
    expect(s.carriedFrom).toBe("2026-09-23");
    expect(s.expiredFields).toEqual(["epsBeat"]);
    expect(s.held).toEqual({ valueEur: 300, weightPercent: 25 });
    expect(s.technicals).toBeNull();
    expect(s.evidence.map((e) => e.url)).toEqual(["https://sec.gov/guidanceRaised"]);
    expect(s.matchedRules).toEqual(["above_ma"]);
  });
  it("builds the input from the database rows", async () => {
    const calls: string[] = [];
    const pool = { query: async (sql: string) => {
      calls.push(sql);
      if (sql.includes("FROM portfolio_baseline")) return { rows: [{ as_of: "2026-10-05", source: "manual", cash_eur: "600.00", monthly_contribution_eur: "200", positions: sampleBaseline.positions }] };
      if (sql.includes("FROM trade_ideas")) return { rows: [] };
      if (sql.includes("FROM score_results")) return { rows: [row("NVDA", "Setup met (>=18)", 19), row("ZZZ", "Ignore", 2)] };
      if (sql.includes("FROM research_findings")) return { rows: [] };
      if (sql.includes("FROM source_documents") && sql.includes("doc_type")) return { rows: [{ symbol: "NVDA", doc_type: "8-K EX-99.1", url: "https://sec.gov/ex991", published_at: "2026-09-30" }, { symbol: "NVDA", doc_type: "10-Q", url: "https://sec.gov/10q", published_at: "2026-08-26" }] };
      if (sql.includes("FROM source_documents")) return { rows: [{ url: "https://sec.gov/epsBeat" }] };
      if (sql.includes("FROM corporate_actions")) return { rows: [{ ticker: "NVDA", action_date: new Date(Date.UTC(2026, 0, 1) + 255 * 86400000).toISOString().slice(0, 10), ratio: "4" }] };
      if (sql.includes("FROM daily_bars")) return { rows: Array.from({ length: 260 }, (_, i) => ({ ticker: "NVDA", bar_date: new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: String((50 + i * 0.3) * (i < 255 ? 4 : 1)), high: String((51 + i * 0.3) * (i < 255 ? 4 : 1)), low: String((49 + i * 0.3) * (i < 255 ? 4 : 1)), close: String((50 + i * 0.3) * (i < 255 ? 4 : 1)), volume: String(i < 255 ? 250000 : 1000000) })) };
      return { rows: [c("epsBeat", { symbol: "NVDA" }), c("revenueAccelerating", { symbol: "NVDA" })] };
    } };
    const input = await buildJudgeInput(pool as never, "2026-10-05", new Date("2026-10-05T20:00:00Z"));
    expect(input.symbols.map((s) => s.symbol)).toEqual(["NVDA"]);
    expect(input.portfolio?.cashEur).toBe(600);
    expect(input.portfolio?.investedEur).toBe(3030);
    expect(input.benchmark.symbol).toBe("CSPX");
    expect(calls.some((s) => s.includes("carried_from"))).toBe(true);
    expect(input.ruleConfigVersion).toBe(SIGNAL_RULES.version);
    expect(input.symbols[0].technicals?.regime).toBe("uptrend");
    expect(input.symbols[0].technicals?.belowHigh52wPercent).toBeLessThan(2);
    expect(calls.some((sql) => sql.includes("FROM corporate_actions"))).toBe(true);
    expect(input.symbols[0].evidence.map((e) => [e.url, e.label])).toEqual([["https://sec.gov/epsBeat", null], ["https://sec.gov/ex991", "Earnings release"], ["https://sec.gov/10q", "10-Q"]]);
    expect(calls.some((sql) => sql.includes("d.meta->>'display_allowed' = 'true'"))).toBe(true);
    expect(JSON.stringify(input)).not.toContain("costEur");
    expect(JSON.stringify(input.symbols)).not.toMatch(/"bars"|"open"/);
    const sig = input.signals.find((x) => x.symbol === "NVDA")!;
    expect(sig.action).toBe("WATCH");
    expect(sig.signature).toMatch(/^WATCH\|/);
  });
  it.each(["null", "disputed", "unverified"])("uses newer %s consensus over a stored positive audit at the build boundary", async (replacement) => {
    const ruleHits = [["revenue-acceleration", 4], ["earnings", 3], ["catalyst", 2], ["accumulation", 1], ["rotation", 2], ["macro-data", 3]].map(([id, points]) => ({ id, points, matched: true }));
    const stored = row("X", "Watch", 15, { ruleHits, asOf: "2026-12-02" });
    const saved = JSON.stringify(stored);
    const latest = [c("revenueAccelerating"), c("revenueDeclining", { value: false }), c("guidanceCut", { value: false }), ...["epsBeat", "guidanceRaised", "productCatalyst", "insiderOrInstitutionalBuying"].map((field) => c(field, { as_of: "2026-12-03", evidence_refs: [], value: replacement === "null" ? null : true, agreement: replacement === "disputed" ? "disputed" : "agree", verified: replacement !== "unverified" })), c("dataTailwind", { as_of: "2026-07-15" }), c("sectorRotationIntoGrowth", { as_of: "2026-07-15" })];
    const pool = { query: async (sql: string) => {
      if (sql.includes("FROM score_results")) return { rows: [stored] };
      if (sql.includes("FROM consensus_findings")) return { rows: latest };
      return { rows: [] };
    } };
    vi.stubEnv("CARRY_FORWARD", "on");
    const input = await buildJudgeInput(pool as never, "2026-12-03");
    expect(input.signals[0]).toMatchObject({ action: "WATCH", scores: { data: { earned: 4, evidenced: 4, coverage: 40 }, macro: { earned: 0, evidenced: 0, coverage: 0 } } });
    expect(input.symbols[0].expiredFields).toEqual(["dataTailwind", "sectorRotationIntoGrowth"]);
    expect(JSON.stringify(stored)).toBe(saved);
  });
  it.each([1.249, 1.25, 1.251])("uses measured volume at the judge boundary rather than a rounded audit ratio (%s)", async (ratio) => {
    const ruleHits = [{ id: "revenue-acceleration", points: 4, matched: true }, { id: "accumulation", points: 1, matched: true, detail: "up/down volume 1.25; insider buying: true" }];
    const prices = Array.from({ length: 51 }, (_, index) => ({ ticker: "X", bar_date: new Date(Date.UTC(2026, 9, 1) + index * 86400000).toISOString().slice(0, 10), open: "100", high: "102", low: "99", close: index % 2 ? "101" : "100", volume: String(index % 2 ? ratio * 100 : 100) }));
    const pool = { query: async (sql: string) => {
      if (sql.includes("FROM score_results")) return { rows: [row("X", "Watch", 5, { ruleHits })] };
      if (sql.includes("FROM consensus_findings")) return { rows: [c("revenueAccelerating"), c("revenueDeclining", { value: false }), c("insiderOrInstitutionalBuying", { value: null })] };
      if (sql.includes("FROM daily_bars")) return { rows: prices };
      return { rows: [] };
    } };
    const input = await buildJudgeInput(pool as never, "2026-12-03");
    expect(input.symbols[0].accumulationVolume).toBe(ratio >= 1.25);
    expect(input.signals[0].scores?.data).toMatchObject({ earned: ratio >= 1.25 ? 5 : 4, evidenced: ratio >= 1.25 ? 5 : 4 });
  });
  it.each(["Unknown", "", "   ", null])("falls back to SPY for sector %s in requested-only mode", async (sector) => {
    const calls: { sql: string; args: unknown[] }[] = [];
    const prices = ["X", "SPY"].flatMap((ticker) => Array.from({ length: 260 }, (_, index) => ({ ticker, bar_date: new Date(Date.UTC(2026, 0, 1) + index * 86400000).toISOString().slice(0, 10), open: "100", high: "101", low: "99", close: "100", volume: "1000" })));
    const pool = { query: async (sql: string, args: unknown[] = []) => {
      calls.push({ sql, args });
      if (sql.includes("FROM score_results")) return { rows: [{ ...(row("X", "Watch", 16) as object), sector }, { ...(row("OTHER", "Watch", 16) as object), sector }] };
      if (sql.includes("FROM daily_bars")) return { rows: prices };
      return { rows: [] };
    } };
    const input = await buildJudgeInput(pool as never, "2026-10-05", new Date("2026-10-05T20:00:00Z"), 1, ["X"], true);
    expect(calls.find((call) => call.sql.includes("FROM daily_bars"))?.args[0]).toEqual(["X", "SPY"]);
    expect(input.symbols[0].technicals?.benchmarkKind52w).toBe("SPY");
  });
  it("caches sector comparisons by score date while held misses read only held prices and SPY", async () => {
    const calls: string[][] = [];
    const names = ["A", "B", "OTHER", "SPY"];
    const prices = names.flatMap((ticker) => Array.from({ length: 260 }, (_, index) => ({ ticker, bar_date: new Date(Date.UTC(2026, 0, 1) + index * 86400000).toISOString().slice(0, 10), open: "100", high: "100", low: "99", close: "90", volume: "1000" })));
    const pool = { query: async (sql: string, args: unknown[] = []) => {
      if (sql.includes("FROM score_results")) return { rows: [row("A", "Watch", 16), row("B", "Watch", 16), { ...(row("OTHER", "Watch", 16) as object), sector: "Energy" }] };
      if (sql.includes("FROM daily_bars")) { const tickers = args[0] as string[]; calls.push(tickers); return { rows: prices.filter((price) => tickers.includes(price.ticker)) }; }
      return { rows: [] };
    } };
    const first = await buildJudgeInput(pool as never, "2026-10-05", new Date(), 1, ["A"], true);
    expect(first.symbols[0].technicals?.benchmarkKind52w).toBe("sector");
    const second = await buildJudgeInput(pool as never, "2026-10-05", new Date(), 1, ["B"], true);
    expect(second.symbols[0].technicals?.benchmarkDrawdown52wPercent).toBe(10);
    expect(calls).toEqual([["A", "SPY"], ["A", "B"], ["B", "SPY"]]);
    await buildJudgeInput(pool as never, "2026-10-06", new Date(), 1, ["A"], true);
    expect(calls.at(-1)).toEqual(["A", "B"]);
  });
  it("measures the full-universe judge read with a bounded 395-name fixture", async () => {
    const names = Array.from({ length: 395 }, (_, index) => `FIX${index}`);
    const rows = names.map((ticker, index) => ({ ...(row(ticker, "Watch", 16) as object), sector: `Sector ${index % 11}` }));
    const tickers = [...names, "SPY"];
    const prices = tickers.flatMap((ticker) => Array.from({ length: 290 }, (_, index) => ({ ticker, bar_date: new Date(Date.UTC(2026, 0, 1) + index * 86400000).toISOString().slice(0, 10), open: "100", high: "101", low: "99", close: "100", volume: "1000" })));
    let rowsRead = 0;
    const pool = { query: async (sql: string) => {
      if (sql.includes("FROM score_results")) return { rows };
      if (sql.includes("FROM daily_bars")) { rowsRead += prices.length; return { rows: prices }; }
      return { rows: [] };
    } };
    const started = performance.now();
    const input = await buildJudgeInput(pool as never, "2026-10-17");
    process.stdout.write(`${JSON.stringify({ fixture: "judge-395", rowsRead, milliseconds: Math.round(performance.now() - started) })}\n`);
    expect(rowsRead).toBe(114840);
    expect(input.symbols).toHaveLength(12);
  });
  it("passes only dated EODHD rows observed by the score date", async () => {
    vi.stubEnv("EODHD_PRIVATE_USE", "on");
    const queries: string[] = [];
    const pool = { query: async (sql: string) => {
      queries.push(sql);
      if (sql.includes("FROM portfolio_baseline") || sql.includes("FROM trade_ideas")) return { rows: [] };
      if (sql.includes("FROM score_results")) return { rows: [row("X", "Watch", 16)] };
      if (sql.includes("FROM fundamentals_pit")) return { rows: [{ ticker: "X", period_end: "2026-06-30", filed: "2026-08-01", observed_on: "2026-08-02", value: "1250000", unit: "USD", accession: "eodhd:X:2026Q2" }] };
      if (sql.includes("FROM eps_history")) return { rows: [{ ticker: "X", fiscal_date_ending: "2026-06-30", reported_date: "2026-08-01", observed_on: "2026-08-02", reported_eps: "1.25", estimated_eps: "1.1", surprise_pct: "13.6" }] };
      if (sql.includes("FROM collected_facts")) return { rows: [{ symbol: "X", fact_key: "catalyst_8k_" + "eodhd", as_of: "2026-10-05", observed_on: "2026-10-05", value: { kind: "earnings_revision" } }] };
      return { rows: [] };
    } };
    const input = await buildJudgeInput(pool as never, "2026-10-05");
    expect(input.symbols[0].structuredFacts.map((fact) => fact.kind)).toEqual(["revenue", "eps", "catalyst"]);
    expect(input.symbols[0].structuredFacts[0].provenance).toBe("eodhd:X:2026Q2");
    expect(input.symbols[0].researchFacts).toEqual([]);
    expect(queries.find((sql) => sql.includes("FROM fundamentals_pit"))).toContain("first_seen_at::date<=$2::date");
    expect(queries.find((sql) => sql.includes("FROM fundamentals_pit"))).toContain("period_end<=$2::date");
    expect(queries.find((sql) => sql.includes("FROM eps_history"))).toContain("fiscal_date_ending<=$2::date");
    expect(queries.some((sql) => sql.includes("FROM research_findings"))).toBe(false);
  });
  it("does not pass a display_allowed=false or missing document to the judge", () => {
    const rows = [c("epsBeat", { evidence_refs: [{ url: "https://sec.gov/cleared" }, { url: "https://sec.gov/restricted" }, { url: "https://sec.gov/legacy" }] })];
    const symbol = shapeSymbol(row("X", "Watch", 16), rows, null, 0, null, new Set(["https://sec.gov/cleared"]));
    expect(symbol.evidence.map((e) => e.url)).toEqual(["https://sec.gov/cleared"]);
  });
  it("collects evidence from every verified finding, SEC XBRL and Form 4 included, and labels it", () => {
    const xbrl = "https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json";
    const f4 = "https://www.sec.gov/Archives/edgar/data/1/form4.xml";
    const rows = [
      c("revenueAccelerating", { agreement: "xbrl_override", evidence_refs: [{ url: xbrl, publishedAt: "2026-10-05" }] }),
      c("insiderOrInstitutionalBuying", { agreement: "xbrl_override", evidence_refs: [{ url: f4, publishedAt: "2026-09-20", fiscalPeriod: "Form 4 trades, 90 days to 2026-10-01" }] }),
      c("epsBeat", { agreement: "data_rule", evidence_refs: [{ url: "https://www.alphavantage.co/query?function=EARNINGS&symbol=X#2026-0", publishedAt: "2026-10-01" }] }),
      c("dataTailwind", { agreement: "data_rule", evidence_refs: [{ url: "https://fred.stlouisfed.org/series/DGS10" }, { url: "https://www.cboe.com/vix" }] }),
      c("guidanceRaised", { agreement: "disputed", verified: false, evidence_refs: [{ url: "https://sec.gov/disputed", publishedAt: "2026-10-04" }] }),
      c("productCatalyst", { agreement: "single", verified: false, evidence_refs: [{ url: "https://sec.gov/single", publishedAt: "2026-10-04" }] }),
    ];
    const ev = collectEvidence(rows, new Set([f4, "https://sec.gov/disputed", "https://sec.gov/single"]));
    expect(ev.map((e) => [e.url, e.label])).toEqual([[xbrl, "SEC XBRL"], [f4, "SEC Form 4"]]);
  });
  it("adds earnings release and 10-Q, dedupes by url, sorts newest first and caps", () => {
    const rows = Array.from({ length: 10 }, (_, i) => c(`f${i}`, { evidence_refs: [{ url: `https://sec.gov/d${i}`, publishedAt: `2026-09-${String(10 + i).padStart(2, "0")}` }, { url: "https://sec.gov/dup", publishedAt: "2026-09-01" }] }));
    const cleared = new Set([...rows.flatMap((r) => (r as { evidence_refs: { url: string }[] }).evidence_refs.map((e) => e.url)), "https://sec.gov/ex991"]);
    const ev = collectEvidence(rows, cleared, [{ url: "https://sec.gov/ex991", docType: "8-K EX-99.1", publishedAt: "2026-10-02" }, { url: "https://sec.gov/10q", docType: "10-Q", publishedAt: "2026-08-03" }, { url: "https://sec.gov/d3", docType: "10-Q", publishedAt: "2026-09-13" }]);
    expect(ev).toHaveLength(MAX_EVIDENCE_PER_SYMBOL);
    expect(ev[0]).toMatchObject({ url: "https://sec.gov/ex991", label: "Earnings release" });
    expect(new Set(ev.map((e) => e.url)).size).toBe(ev.length);
    expect(ev.map((e) => e.publishedAt)).toEqual([...ev.map((e) => e.publishedAt)].sort().reverse());
    expect(ev.map((e) => e.url)).not.toContain("https://sec.gov/10q");
    expect(collectEvidence([], new Set(), [{ url: "https://sec.gov/10q", docType: "10-Q", publishedAt: "2026-08-03" }])[0].label).toBe("10-Q");
  });
  it("signals ignore cost basis and are stable for the same symbols in any order", () => {
    const rows = ([row("A", "Watch", 16), row("B", "Watch", 17)] as unknown as (Parameters<typeof shapeSymbol>[0] & { ticker: string })[]).map((r) => shapeSymbol(r, [c("epsBeat", { symbol: r.ticker }), c("revenueAccelerating", { symbol: r.ticker })], sampleBaseline, 3030, null));
    const p = { ...sampleBaseline, investedEur: 3030 };
    expect(signalsFor([...rows].reverse(), p)).toEqual(signalsFor(rows, p));
  });
  it("changes the signature on the first qualifying drawdown even at the same ADD tier", () => {
    const facts = [c("revenueDeclining", { value: false }), c("revenueAccelerating"), c("epsBeat"), c("guidanceRaised"), c("productCatalyst", { value: false })];
    const technicals = { date: "2026-10-05", regime: "downtrend", belowHigh52wPercent: 20, belowHigh63Percent: 14, benchmarkDrawdown52wPercent: 10, benchmarkKind52w: "sector", stabilisedHigherLow: true, vsMa20Percent: -1 } as never;
    const ruleHits = [["revenue-acceleration", 4], ["earnings", 3], ["catalyst", 2], ["accumulation", 1]].map(([id, points]) => ({ id, points, matched: id === "revenue-acceleration" || id === "earnings" }));
    const symbol = shapeSymbol(row("X", "Watch", 16, { ruleHits }), facts, null, 0, technicals);
    const signal = signalsFor([symbol], null)[0];
    expect(signal.action).toBe("ADD");
    expect(signal.signature).toMatch(/\|drawdown$/);
  });
  it("the baseline never changes a signature: it holds the action, ratings and tier, not the EUR band", () => {
    const rows = ([row("A", "Setup met (>=18)", 19), row("B", "Watch", 16)] as unknown as (Parameters<typeof shapeSymbol>[0] & { ticker: string })[]).map((r) => shapeSymbol(r, [c("epsBeat", { symbol: r.ticker }), c("revenueAccelerating", { symbol: r.ticker })], sampleBaseline, 3030, null));
    const key = (s: ReturnType<typeof signalsFor>[number]) => [s.symbol, s.action, s.sizeTier, s.signature];
    expect(signalsFor(rows, null).map(key)).toEqual(signalsFor(rows, { ...sampleBaseline, investedEur: 3030 }).map(key));
    expect(signalsFor(rows.map((s) => ({ ...s, held: { valueEur: 300, weightPercent: 10 } })), { ...sampleBaseline, investedEur: 3030 }).map(key)).toEqual(signalsFor(rows.map((s) => ({ ...s, held: null })), null).map(key));
    for (const s of signalsFor(rows, null)) {
      expect(s.signature).toBe(`${s.action}|${s.ratings.company}|${s.ratings.entry}|${s.ratings.catalyst}|${s.sizeTier}`);
      expect([s.amountMinEur, s.amountMaxEur]).toEqual([0, 0]);
    }
  });
  it("accepts the baseline shape, hand filled or from IBKR, and rejects loose data", () => {
    expect(baselineSchema.safeParse(sampleBaseline).success).toBe(true);
    expect(baselineSchema.safeParse({ ...sampleBaseline, source: "ibkr-mcp" }).success).toBe(true);
    expect(baselineSchema.safeParse({ ...sampleBaseline, cashEur: -1 }).success).toBe(false);
    expect(baselineSchema.safeParse({ ...sampleBaseline, positions: [{ symbol: "nvda", valueEur: 1 }] }).success).toBe(false);
    expect(baselineSchema.safeParse({ ...sampleBaseline, accountId: "U1" }).success).toBe(false);
  });
});

it.each(["off", "on"])("includes EODHD judge evidence only with private use on (%s)", (mode) => {
  vi.stubEnv("EODHD_PRIVATE_USE", mode);
  const url = "https://eodhd.com/financial-apis/stock-etfs-fundamental-data-feeds";
  const spoofed = "https://eodhd.com.evil.test/financial-apis/stock-etfs-fundamental-data-feeds";
  const evidence = collectEvidence([c("revenueAccelerating", { agreement: "xbrl_override", evidence_refs: [{ url }, { url: spoofed }] })], new Set());
  expect(evidence.map((e) => e.url)).toEqual(mode === "on" ? [url] : []);
});
