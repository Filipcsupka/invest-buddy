import { cache } from "react";
import { flags } from "../config/flags";
import { getPool } from "../db/pool";
import { CACHE_TAGS, webCached } from "./web-cache";
import { listIdeas, type StoredIdea } from "../db/ideas";
import { symbolReviewDates } from "../db/extraction-runs";
import { sampleIdeas } from "../ideas/fixtures";
import { showsOnCompanyPage } from "../ideas/public";
import { SCORE_RULES_VERSION } from "../engine/score";
import { SIGNAL_RULES } from "../engine/signals";
import { buildJudgeInput } from "../db/judge-input";

/**
 * Ideas carry the owner's EUR band, which ADR-001 keeps out of public pages.
 * The ideas page also requires ADVICE_OUTPUT before it can show action wording.
 */
export const ideasEnabled = () => flags().IDEAS_PAGE;

export interface IdeasData { rows: StoredIdea[]; sample: boolean }
async function storedIdeasUncached(limit = 50): Promise<IdeasData> {
  if (process.env.DATA_MODE === "fixture") return { rows: sampleIdeas, sample: true };
  if (!process.env.DATABASE_URL) return { rows: [], sample: false };
  const db = getPool(); if (!db) return { rows: [], sample: false };
  return { rows: await listIdeas(db, limit), sample: false };
}
const storedIdeas = cache(webCached(storedIdeasUncached, "stored-ideas", [CACHE_TAGS.ideas], { bypass: () => !process.env.DATABASE_URL || !getPool() }));

async function latestIdeasUncached(limit = 50): Promise<IdeasData> {
  const data = await storedIdeas(limit);
  if (data.sample) return data;
  const rows = data.rows;
  const matches = await Promise.all(rows.map(currentIdeaMatch));
  return { rows: rows.filter((_, index) => matches[index] !== null), sample: false };
}
/** Per-request memo: the idea card and any other caller with the same limit share one query. */
export const latestIdeas = cache(webCached(latestIdeasUncached, "latest-ideas", [CACHE_TAGS.ideas, CACHE_TAGS.scores], { bypass: () => !process.env.DATABASE_URL || !getPool() }));

/** Latest idea for one ticker when it is worth a card on the company page (not HOLD). A read failure hides the card instead of breaking the page. */
const buyAction = (action: string) => ["START_POSITION", "ADD", "HIGH_CONVICTION_ADD"].includes(action);
const currentSignal = webCached(async (symbol: string, asOf: string) => {
  const db = getPool();
  if (!db) return null;
  const current = await buildJudgeInput(db, asOf, new Date(), 1, [symbol], true);
  return current.signals.find((row) => row.symbol === symbol) ?? null;
}, "current-idea-signal", [CACHE_TAGS.scores], { bypass: () => !getPool() });

async function currentIdeaMatch(idea: StoredIdea) {
  try {
    if (idea.ruleConfigVersion !== SIGNAL_RULES.version) return null;
    const db = getPool();
    if (!db) return null;
    const symbol = idea.symbol.toUpperCase();
    const latest = await db.query<{ as_of: string; rules_version: string | null }>(`SELECT s.as_of::text AS as_of, r.rules_version FROM score_results s LEFT JOIN score_input_snapshots r ON r.ticker=s.ticker AND r.as_of=s.as_of AND r.inputs_fingerprint=s.inputs_fingerprint WHERE s.ticker=$1 ORDER BY s.as_of DESC LIMIT 1`, [symbol]);
    if (!latest.rows[0]?.as_of || latest.rows[0].rules_version !== SCORE_RULES_VERSION) return null;
    const signal = await currentSignal(symbol, latest.rows[0].as_of);
    if (!signal || (buyAction(idea.action) ? !buyAction(signal.action) : idea.action !== signal.action)) return null;
    return signal;
  } catch { return null; }
}

async function companyIdeaUncached(symbol: string): Promise<{ idea: StoredIdea; sample: boolean; drawdownEntry?: boolean } | null> {
  try {
    const data = await storedIdeas(200);
    const idea = data.rows.find((row) => row.symbol === symbol.toUpperCase());
    if (!idea || !showsOnCompanyPage(idea) || idea.ruleConfigVersion !== SIGNAL_RULES.version) return null;
    if (data.sample) return { idea, sample: true };
    const signal = await currentIdeaMatch(idea);
    if (!signal) return null;
    return { idea, sample: false, drawdownEntry: signal.reasons.some((reason) => reason.startsWith("Drawdown entry:")) };
  } catch { return null; }
}
const cachedCompanyIdea = webCached(companyIdeaUncached, "company-idea", [CACHE_TAGS.ideas, CACHE_TAGS.scores], { bypass: () => !getPool() });
export const companyIdea = (symbol: string) => cachedCompanyIdea(symbol.toUpperCase());

/** Review dates for the company page stamp. Hidden (null) on fixture data, without a database, or on a read failure. */
async function companyReviewUncached(symbol: string): Promise<{ lastReviewed: string; nextDue: string } | null> {
  if (process.env.DATA_MODE === "fixture" || !process.env.DATABASE_URL) return null;
  const db = getPool(); if (!db) return null;
  try { return await symbolReviewDates(db, symbol.toUpperCase()); }
  catch { return null; }
}
const cachedCompanyReview = webCached(companyReviewUncached, "company-review", [CACHE_TAGS.ideas], { bypass: () => !getPool() });
export const companyReview = (symbol: string) => cachedCompanyReview(symbol.toUpperCase());
