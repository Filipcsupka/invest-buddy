import { describe, expect, it } from "vitest";
import { computeSignals, confirmed, ratings, SIGNAL_RULES, SIZE_TIERS, TIERS_FOR_ACTION, tierFits, type SignalField, type SignalPortfolio, type SignalRuleHit, type SignalSymbolInput } from "./signals";
import type { Technicals } from "../data/technicals";
import { CONFIRMED_FUNDAMENTAL_AGREEMENTS } from "./agreements";
import { CONFIRMED_FUNDAMENTAL_AGREEMENTS as PROVIDER_AGREEMENTS } from "../data/db-provider";

const tech = (over: Partial<Technicals> = {}): Technicals => ({ date: "2026-10-05", close: 100, return1dPercent: 0.5, return5dPercent: -3, return20dPercent: 2, return60dPercent: 8, vsMa20Percent: -2, vsMa50Percent: 4, vsMa200Percent: 15, belowHigh20Percent: 7, belowHigh52wPercent: 8, aboveLow52wPercent: 60, rangePosition52w: 85, rsi14: 48, avgVolume20: 1e6, volumeRatio: 1, atrPercent14: 2.5, relativeStrength20: 1.5, relativeStrength60: 3, regime: "pullback", ...over });
const f = (value: boolean | null, over: Partial<SignalField> = {}): SignalField => ({ value, agreement: "agree", verified: true, carriedFrom: null, ...over });
const WEIGHTS: [string, number][] = [["revenue-acceleration", 4], ["earnings", 3], ["catalyst", 2], ["accumulation", 1], ["above-ma", 3], ["uptrend", 3], ["green-volume", 2], ["dip", 2], ["rotation", 2], ["macro-data", 3]];
/** Rule hits of the Guide score, derived the way score() would from the fields and the regime: a fixture helper, not production code. */
const hitsFor = (fields: Record<string, SignalField>, t: Technicals | null): SignalRuleHit[] => {
  const v = (n: string) => fields[n]?.value === true;
  const regime = t?.regime;
  const matched = new Set<string>([
    ...(v("revenueAccelerating") ? ["revenue-acceleration"] : []), ...(v("epsBeat") || v("guidanceRaised") ? ["earnings"] : []), ...(v("productCatalyst") ? ["catalyst"] : []), ...(v("insiderOrInstitutionalBuying") ? ["accumulation"] : []),
    ...(regime === "pullback" || regime === "uptrend" ? ["above-ma", "uptrend", "green-volume"] : regime === "range" ? ["above-ma", "green-volume"] : []), ...(regime === "pullback" ? ["dip"] : []),
  ]);
  return WEIGHTS.map(([id, points]) => ({ id, points, matched: matched.has(id) }));
};
const sym = (symbol: string, over: Partial<SignalSymbolInput> = {}): SignalSymbolInput => {
  const base = {
    symbol, held: null, score: { total: 19, state: "Setup met (>=18)" },
    fields: { revenueAccelerating: f(true), revenueDeclining: f(false), epsBeat: f(true), guidanceRaised: f(true), guidanceCut: f(false), productCatalyst: f(true) },
    expiredFields: [], technicals: tech(), ...over,
  };
  return { ...base, ruleHits: over.ruleHits ?? hitsFor(base.fields, base.technicals) };
};
const portfolio = (over: Partial<SignalPortfolio> = {}): SignalPortfolio => ({ cashEur: 1000, investedEur: 3000, positions: [{ symbol: "CSPX", valueEur: 2100 }], monthlyContributionEur: 200, ...over });
const one = (s: SignalSymbolInput, p: SignalPortfolio | null = null) => computeSignals([s], p).find((x) => x.symbol === s.symbol)!;
/** Range regime, healthy RSI, no relative strength: entry Good, not Strong, no pullback. */
const flatEntry = tech({ regime: "range", rsi14: 50, relativeStrength20: null, relativeStrength60: null });
/** No fresh execution, so no conviction: a good entry gives ADD. */
const noExec = { ...sym("X").fields, epsBeat: f(false), guidanceRaised: f(false), insiderOrInstitutionalBuying: f(false) };
/** Carried revenue data: company capped at Good, so a start stays a STARTER. */
const starterFields = { ...sym("X").fields, revenueAccelerating: f(true, { carriedFrom: "2026-09-20" }) };
const decision = (s: { action: string; sizeTier: string; ratings: unknown; unconfirmed: boolean; reasons: string[] }) => ({ action: s.action, sizeTier: s.sizeTier, ratings: s.ratings, unconfirmed: s.unconfirmed, reasons: s.reasons });

describe("independent Data and Technical eligibility", () => {
  const asml = () => sym("ASML", {
    score: { total: 7, state: "Ignore", evidencedMax: 24 },
    fields: { revenueAccelerating: f(true), revenueDeclining: f(false), epsBeat: f(true), guidanceRaised: f(null), guidanceCut: f(false), productCatalyst: f(false), insiderOrInstitutionalBuying: f(null) },
    technicals: tech({ regime: "downtrend", belowHigh52wPercent: 20, belowHigh63Percent: 14, benchmarkDrawdown52wPercent: 10, stabilisedHigherLow: true }),
  });
  const input = () => {
    const s = asml();
    s.ruleHits = s.ruleHits.map((hit) => hit.id === "accumulation" ? { ...hit, matched: false, unknown: true, detail: "up/down volume 0.65; insider buying: unknown" } : hit);
    return s;
  };
  it("permits Data 7/10, Technical 0/10 only through confirmed quality drawdown", () => {
    const s = input();
    expect(one(s)).toMatchObject({ action: "ADD", sizeTier: "ADD_THIRD", scores: { data: { earned: 7, evidenced: 9, percent: 70 }, technical: { earned: 0, evidenced: 10, percent: 0 } } });
    expect(one({ ...s, technicals: { ...s.technicals!, stabilisedHigherLow: false } }).action).toBe("WATCH");
    expect(one({ ...s, held: { valueEur: 1 }, technicals: { ...s.technicals!, stabilisedHigherLow: false } }).action).toBe("HOLD");
    expect(one({ ...s, technicals: { ...s.technicals!, benchmarkDrawdown52wPercent: null } }).action).toBe("WATCH");
    expect(one({ ...s, expiredFields: ["epsBeat"] }).action).toBe("WATCH");
  });
  it("does not let strong Technicals compensate for Data 4/10", () => {
    const s = sym("RALLY", { fields: { ...sym("X").fields, epsBeat: f(false), guidanceRaised: f(false), productCatalyst: f(false) } });
    expect(one(s)).toMatchObject({ action: "WATCH", scores: { data: { earned: 4 }, technical: { earned: 10 } } });
  });
  it("does not turn 2/10 core Technicals into ordinary entry using filters", () => {
    const s = sym("FILTER");
    s.ruleHits = s.ruleHits.map((hit) => ["above-ma", "uptrend", "dip"].includes(hit.id) ? { ...hit, matched: false } : hit);
    expect(ratings(s).points.entry).toBe(5);
    expect(one(s)).toMatchObject({ action: "WATCH", scores: { technical: { earned: 2 } } });
  });
  it("keeps unknown evidence out of both earned points and the coverage guard", () => {
    const s = input();
    s.fields.productCatalyst = f(null);
    s.ruleHits = s.ruleHits.map((hit) => hit.id === "catalyst" ? { ...hit, matched: true, unknown: true } : hit);
    expect(one(s)).toMatchObject({ action: "WATCH", scores: { data: { earned: 7, evidenced: 7, percent: 70 } } });
  });
  it("preserves a current EPS positive when guidance expires, without mutating the audit", () => {
    const s = input();
    const before = JSON.stringify(s);
    expect(one({ ...s, expiredFields: ["guidanceRaised"] })).toMatchObject({ action: "ADD", scores: { data: { earned: 7, evidenced: 9 } } });
    expect(JSON.stringify(s)).toBe(before);
  });
  it("does not infer a passing volume proxy from a rounded threshold when insiders expire", () => {
    const s = input();
    s.ruleHits = s.ruleHits.map((hit) => hit.id === "accumulation" ? { ...hit, matched: true, unknown: false, detail: "up/down volume 1.25; insider buying: true" } : hit);
    const signal = one({ ...s, expiredFields: ["insiderOrInstitutionalBuying"] });
    expect(signal.scores?.data).toMatchObject({ earned: 7, evidenced: 9 });
  });
  it.each([f(null), f(true, { verified: false }), f(true, { agreement: "disputed" })])("reconciles all Data rules with current confirmation without expiry (%j)", (replacement) => {
    const s = sym("REPLACED");
    s.ruleHits = WEIGHTS.map(([id, points]) => ({ id, points, matched: true }));
    for (const field of ["revenueAccelerating", "epsBeat", "guidanceRaised", "productCatalyst", "insiderOrInstitutionalBuying"]) s.fields[field] = replacement;
    const saved = JSON.stringify(s);
    expect(one(s)).toMatchObject({ action: "WATCH", scores: { data: { earned: 0, evidenced: 0, coverage: 0 } } });
    expect(one({ ...s, held: { valueEur: 100 } })).toMatchObject({ action: "HOLD" });
    expect(JSON.stringify(s)).toBe(saved);
  });
  it.each(["epsBeat", "guidanceRaised"])("keeps the independently confirmed earnings branch %s", (field) => {
    const s = sym("OR");
    s.fields.epsBeat = f(null);
    s.fields.guidanceRaised = f(true, { agreement: "disputed" });
    s.fields[field] = f(true);
    expect(one(s).scores?.data.earned).toBe(9);
  });
  it.each(["epsBeat", "guidanceRaised"])("keeps fresh catalyst points from %s beside a carried earnings branch", (field) => {
    const s = sym("FRESH");
    s.fields.epsBeat = f(true, { carriedFrom: "2026-09-01" });
    s.fields.guidanceRaised = f(true, { carriedFrom: "2026-09-01" });
    s.fields[field] = f(true);
    expect(one(s).points.catalyst).toBe(5);
  });
  it("keeps a measured volume proxy when current insider consensus is missing", () => {
    const s = sym("VOLUME");
    s.ruleHits = s.ruleHits.map((hit) => hit.id === "accumulation" ? { ...hit, matched: true, detail: "up/down volume 2.00; insider buying: true" } : hit);
    s.fields.insiderOrInstitutionalBuying = f(null);
    expect(one(s).scores?.data).toMatchObject({ earned: 10, evidenced: 10 });
  });
  it.each(["expired", "null", "unverified", "disputed"])("derives Macro context from effective current inputs (%s)", (state) => {
    const s = sym("MACRO");
    s.ruleHits = s.ruleHits.map((hit) => ["rotation", "macro-data"].includes(hit.id) ? { ...hit, matched: true } : hit);
    s.fields.dataTailwind = f(state === "null" ? null : true, { verified: state !== "unverified", agreement: state === "disputed" ? "disputed" : "data_rule" });
    s.fields.sectorRotationIntoGrowth = s.fields.dataTailwind;
    if (state === "expired") s.expiredFields = ["dataTailwind", "sectorRotationIntoGrowth"];
    const saved = JSON.stringify(s);
    expect(one(s).scores?.macro).toMatchObject({ earned: 0, evidenced: 0, coverage: 0 });
    expect(JSON.stringify(s)).toBe(saved);
  });
});

describe("ratings (EN5: derived from the Guide score rule hits)", () => {
  it("company comes from the fundamentals rule hits", () => {
    expect(ratings(sym("A")).ratings.company).toBe("Very strong");
    expect(ratings(sym("A")).points.company).toBe(9);
    expect(ratings(sym("A", { fields: { revenueAccelerating: f(true) } })).ratings.company).toBe("Good");
    expect(ratings(sym("A", { fields: { epsBeat: f(true), revenueAccelerating: f(true) } })).ratings.company).toBe("Strong");
    expect(ratings(sym("A", { fields: { epsBeat: f(false) } })).ratings.company).toBe("Neutral");
    expect(ratings(sym("A", { fields: { narrativeChanged: f(true) } })).ratings.company).toBe("Weak");
    expect(ratings(sym("A", { fields: { narrativeChanged: f(true, { verified: false }) } })).ratings.company).toBe("Neutral");
  });
  it("same rule hits give the same rating as the score", () => {
    const hits = (ids: string[]) => WEIGHTS.map(([id, points]) => ({ id, points, matched: ids.includes(id) }));
    expect(ratings(sym("A", { ruleHits: hits(["revenue-acceleration", "earnings", "catalyst", "accumulation"]) })).ratings.company).toBe("Very strong");
    expect(ratings(sym("A", { ruleHits: hits(["revenue-acceleration", "earnings"]) })).ratings.company).toBe("Strong");
    expect(ratings(sym("A", { ruleHits: hits(["catalyst", "earnings"]) })).ratings.catalyst).toBe("Very strong");
    expect(ratings(sym("A", { ruleHits: hits(["above-ma", "uptrend", "green-volume", "dip"]) })).points.entry).toBe(10 + 3);
  });
  it("insider buying alone never makes a rating Strong", () => {
    const only = WEIGHTS.map(([id, points]) => ({ id, points, matched: id === "accumulation" }));
    const r = ratings(sym("A", { ruleHits: only }));
    expect(r.ratings.company).toBe("Neutral");
    expect(r.ratings.catalyst).toBe("Neutral");
  });
  it("insider buying alone stays under Strong even with lowered thresholds (guard)", () => {
    const only = WEIGHTS.map(([id, points]) => ({ id, points, matched: id === "accumulation" }));
    const low = { ...SIGNAL_RULES, companyThresholds: { "Very strong": 1, Strong: 1, Good: 1, Neutral: 0 }, catalystThresholds: { "Very strong": 1, Strong: 1, Good: 1, Neutral: 0 } } as unknown as typeof SIGNAL_RULES;
    const r = ratings(sym("A", { ruleHits: only }), low);
    expect(r.ratings.company).toBe("Good");
    expect(r.ratings.catalyst).toBe("Good");
  });
  it("a confirmed revenue decline or guidance cut caps Company at Neutral; unconfirmed does not", () => {
    for (const name of ["revenueDeclining", "guidanceCut"]) {
      const fields = { ...sym("A").fields, [name]: f(true) };
      expect(ratings(sym("A", { fields })).ratings.company, name).toBe("Neutral");
      expect(ratings(sym("A", { fields: { ...fields, [name]: f(true, { verified: false }) } })).ratings.company, name).toBe("Very strong");
    }
    expect(ratings(sym("A", { fields: { ...sym("A").fields, guidanceCut: f(true), narrativeChanged: f(true) } })).ratings.company).toBe("Weak");
  });
  it("missing ruleHits count as no hits", () => {
    const s = { ...sym("A"), ruleHits: undefined } as unknown as SignalSymbolInput;
    expect(ratings(s).points).toMatchObject({ company: 0, catalyst: 0 });
  });
  it("a verified_single or data_rule field counts; a single row does not (EN4)", () => {
    const fields = (agreement: string) => ({ productCatalyst: f(true, { agreement }), epsBeat: f(true, { agreement }) });
    for (const agreement of ["verified_single", "data_rule"]) expect(confirmed(sym("A", { fields: fields(agreement) }), "epsBeat"), agreement).toBe(true);
    expect(confirmed(sym("A", { fields: fields("single") }), "epsBeat")).toBeNull();
  });
  it("counts the same agreements as the score inputs (EN4)", () => {
    expect([...PROVIDER_AGREEMENTS]).toEqual([...CONFIRMED_FUNDAMENTAL_AGREEMENTS]);
    for (const agreement of CONFIRMED_FUNDAMENTAL_AGREEMENTS) expect(confirmed(sym("A", { fields: { productCatalyst: f(true, { agreement }) } }), "productCatalyst"), agreement).toBe(true);
    for (const agreement of ["single", "disputed", "none"]) expect(confirmed(sym("A", { fields: { productCatalyst: f(true, { agreement }) } }), "productCatalyst"), agreement).toBeNull();
  });
  it("in-window carried data retains company points and adds nothing to fresh catalyst", () => {
    const carried = sym("A", { fields: { ...sym("A").fields, productCatalyst: f(true, { carriedFrom: "2026-09-20" }), epsBeat: f(true, { carriedFrom: "2026-09-20" }), guidanceRaised: f(true, { carriedFrom: "2026-09-20" }) } });
    expect(ratings(carried).ratings.company).toBe("Very strong");
    expect(ratings(carried).points.catalyst).toBe(0);
  });
  it("entry is the Guide technical points plus the named filters", () => {
    expect(ratings(sym("A")).ratings.entry).toBe("Very strong");
    expect(ratings(sym("A", { technicals: tech({ regime: "downtrend", relativeStrength20: -1, relativeStrength60: -1, rsi14: 35 }) })).ratings.entry).toBe("Weak");
    const extended = tech({ regime: "uptrend", rsi14: 80, vsMa50Percent: 20, relativeStrength20: null, relativeStrength60: null });
    expect(ratings(sym("A", { technicals: extended })).points.entry).toBe(3 + 3 + 2 - 2 - 2);
    expect(ratings(sym("A", { technicals: extended })).ratings.entry).toBe("Neutral");
    expect(ratings(sym("A", { technicals: null })).ratings.entry).toBe("Neutral");
    expect(ratings(sym("A", { technicals: flatEntry })).ratings.entry).toBe("Good");
  });
  it("no private point table is left in SIGNAL_RULES", () => {
    for (const key of ["companyPoints", "catalystPoints", "entryPoints"]) expect(SIGNAL_RULES).not.toHaveProperty(key);
  });
});

describe("actions from data only, no portfolio", () => {
  it("buys a qualifying drawdown at both threshold windows and records each condition", () => {
    const base = sym("DROP", { score: { total: 15, state: "Watch" }, technicals: tech({ regime: "downtrend", belowHigh52wPercent: 20, belowHigh63Percent: 14, benchmarkDrawdown52wPercent: 10, benchmarkDrawdown63Percent: 5, benchmarkKind52w: "sector", stabilisedHigherLow: true }) });
    const at52 = one(base);
    expect(at52).toMatchObject({ action: "ADD", sizeTier: "ADD_THIRD" });
    expect(at52.ruleHits.map((hit) => hit.matched)).toEqual([true, true, true, true]);
    expect(at52.reasons.join(" ")).toContain("sector-peer median");
    const at63 = one({ ...base, technicals: tech({ regime: "downtrend", belowHigh52wPercent: 19.99, belowHigh63Percent: 15, benchmarkDrawdown52wPercent: 0, benchmarkDrawdown63Percent: 5, benchmarkKind63d: "sector", stabilisedHigherLow: true }) });
    expect(at63.action).toBe("ADD");
    expect(at63.reasons.join(" ")).toContain("63-session");
    expect(one({ ...base, technicals: tech({ regime: "downtrend", belowHigh52wPercent: 19.99, belowHigh63Percent: 14.99, benchmarkDrawdown52wPercent: 0, benchmarkDrawdown63Percent: 5, benchmarkKind63d: "sector", stabilisedHigherLow: true }) }).action).toBe("WATCH");
  });
  it("uses Data eligibility instead of the legacy combined floor for drawdown buys", () => {
    const base = sym("DROP", { technicals: tech({ regime: "downtrend", belowHigh52wPercent: 20, benchmarkDrawdown52wPercent: 10, stabilisedHigherLow: true }) });
    const at = (total: number, evidencedMax: number, held: SignalSymbolInput["held"] = null) => one({ ...base, held, score: { total, evidencedMax, state: "Watch" } });
    for (const [total, evidenced] of [[7, 25], [14, 25], [11, 20], [18, 19]]) {
      expect(at(total, evidenced)).toMatchObject({ action: "ADD", sizeTier: "ADD_THIRD" });
      expect(at(total, evidenced, { valueEur: 100 }).action).toBe("ADD");
    }
  });
  it("rejects drawdown size, relative loss, unknown fundamentals and missing stabilisation at their boundaries", () => {
    const base = sym("DROP", { score: { total: 15, state: "Watch" }, technicals: tech({ regime: "downtrend", belowHigh52wPercent: 20, belowHigh63Percent: 14, benchmarkDrawdown52wPercent: 10, benchmarkDrawdown63Percent: 0, benchmarkKind52w: "sector", stabilisedHigherLow: true }) });
    expect(one({ ...base, technicals: { ...base.technicals!, belowHigh52wPercent: 19.99 } }).action).toBe("WATCH");
    expect(one({ ...base, technicals: { ...base.technicals!, benchmarkDrawdown52wPercent: 9.99 } }).action).toBe("WATCH");
    expect(one({ ...base, fields: { ...base.fields, epsBeat: f(null), guidanceRaised: f(null) } }).action).toBe("WATCH");
    expect(one({ ...base, technicals: { ...base.technicals!, stabilisedHigherLow: false } }).action).toBe("WATCH");
    expect(one({ ...base, technicals: { ...base.technicals!, stabilisedHigherLow: false, vsMa20Percent: 0.01 } }).action).toBe("ADD");
  });
  it("uses SPY when no sector peer has a complete window", () => {
    const s = sym("DROP", { score: { total: 15, state: "Watch" }, technicals: tech({ regime: "downtrend", belowHigh52wPercent: 20, belowHigh63Percent: 0, benchmarkDrawdown52wPercent: 11, benchmarkDrawdown63Percent: 0, benchmarkKind52w: "SPY", stabilisedHigherLow: true }) });
    expect(one(s).reasons.join(" ")).toContain("SPY comparison");
    const unknown = one({ ...s, technicals: { ...s.technicals!, benchmarkDrawdown52wPercent: null, benchmarkKind52w: null } });
    expect(unknown.action).toBe("WATCH");
    expect(unknown.ruleHits.find((hit) => hit.id === "drawdown-relative")?.unknown).toBe(true);
  });
  it("needs fresh positive facts, known non-declining revenue and two confirmed key fields", () => {
    const base = sym("QUALITY", { score: { total: 15, state: "Watch" }, technicals: tech({ regime: "downtrend", belowHigh52wPercent: 20, benchmarkDrawdown52wPercent: 10, stabilisedHigherLow: true }) });
    expect(one(base).action).toBe("ADD");
    expect(one({ ...base, held: { valueEur: 100 } }).action).toBe("ADD");
    expect(one({ ...base, fields: { ...base.fields, revenueDeclining: f(null) } }).action).toBe("WATCH");
    expect(one({ ...base, fields: { ...base.fields, revenueDeclining: f(false, { carriedFrom: "2026-09-01" }) } }).action).toBe("WATCH");
    expect(one({ ...base, revenueGrowthCurrent: 10, revenueGrowthPrior: 8, fields: { revenueDeclining: f(false), insiderOrInstitutionalBuying: f(true) } }).action).toBe("WATCH");
    expect(one({ ...base, fields: { ...base.fields, epsBeat: f(true, { carriedFrom: "2026-09-01" }), guidanceRaised: f(true, { carriedFrom: "2026-09-01" }), revenueAccelerating: f(null) } }).action).toBe("WATCH");
    expect(one({ ...base, fields: { ...base.fields, guidanceCut: f(null), earningsMissAndGuidanceCut: f(null) } }).action).toBe("ADD");
  });
  it("requires strong Data with stable growth and accepts an exact relative boundary", () => {
    const base = sym("QUALITY", { score: { total: 15, state: "Watch" }, revenueGrowthCurrent: 25, revenueGrowthPrior: 30, fields: { ...sym("QUALITY").fields, revenueAccelerating: f(false), guidanceRaised: f(null), insiderOrInstitutionalBuying: f(true) }, technicals: tech({ regime: "downtrend", belowHigh52wPercent: 16.51, belowHigh63Percent: 15, benchmarkDrawdown63Percent: 5, stabilisedHigherLow: true }) });
    expect(one(base).action).toBe("ADD");
    expect(one({ ...base, revenueGrowthCurrent: 24.99 }).action).toBe("ADD");
    expect(one({ ...base, revenueGrowthCurrent: 1, revenueGrowthPrior: -1 }).action).toBe("ADD");
    expect(one({ ...base, revenueGrowthCurrent: 0, revenueGrowthPrior: 1 }).action).toBe("ADD")
    expect(one(sym("WEAK", { ...base, fields: { ...base.fields, insiderOrInstitutionalBuying: f(false) }, ruleHits: undefined })).action).toBe("WATCH");;
    const edge = one({ ...base, technicals: { ...base.technicals!, belowHigh63Percent: 16.51, benchmarkDrawdown63Percent: 6.51 } });
    expect(edge.action).toBe("ADD");
  });
  it("blocks ordinary downtrend buys without both a relative comparison and stabilisation", () => {
    const base = sym("TREND", { ruleHits: hitsFor(sym("TREND").fields, tech()), technicals: tech({ regime: "downtrend", belowHigh52wPercent: 9, benchmarkDrawdown52wPercent: 0, stabilisedHigherLow: false, vsMa20Percent: -1 }) });
    expect(one(base).action).toBe("WATCH");
    expect(one({ ...base, held: { valueEur: 100 } }).action).toBe("HOLD");
    expect(one({ ...base, technicals: { ...base.technicals!, stabilisedHigherLow: true, benchmarkDrawdown52wPercent: -2 } }).action).toBe("WATCH");
    expect(one({ ...base, technicals: { ...base.technicals!, stabilisedHigherLow: true } }).action).toBe("HIGH_CONVICTION_ADD");
  });
  it("breaks a held thesis on fundamental damage with a large drop even without a downtrend", () => {
    const s = sym("DROP", { score: { total: 5, state: "Ignore" }, fields: { ...sym("DROP").fields, guidanceCut: f(true) }, technicals: tech({ regime: "range", belowHigh52wPercent: 20 }) });
    expect(one({ ...s, held: { valueEur: 100 } }).action).toBe("THESIS_BROKEN");
    expect(one(s).action).toBe("WATCH");
  });
  it.each([
    { vsMa200Percent: -1, vsMa50Percent: 4 },
    { vsMa200Percent: 5, vsMa50Percent: 10 },
  ])("requires stabilisation for a broken trend even with a range label (%j)", (averages) => {
    const base = sym("RECOVER", { ruleHits: hitsFor(sym("RECOVER").fields, tech()), technicals: tech({ regime: "range", ...averages, belowHigh52wPercent: 9, benchmarkDrawdown52wPercent: 0, stabilisedHigherLow: false, vsMa20Percent: -1 }) });
    expect(one(base).action).toBe("WATCH");
    expect(one({ ...base, held: { valueEur: 100 } }).action).toBe("HOLD");
    expect(one({ ...base, technicals: { ...base.technicals!, stabilisedHigherLow: true } }).action).toBe("HIGH_CONVICTION_ADD");
  });
  it("breaks a held thesis on confirmed fundamental damage with an intact trend", () => {
    const base = sym("DAMAGE", { held: { valueEur: 100 }, fields: { ...sym("DAMAGE").fields, guidanceCut: f(true) }, technicals: tech({ regime: "uptrend", belowHigh52wPercent: 12, belowHigh63Percent: 8 }) });
    expect(one(base).action).toBe("THESIS_BROKEN");
    expect(one({ ...base, held: null }).action).toBe("WATCH");
  });
  it("HIGH_CONVICTION_ADD with tier ADD_HALF when every conviction condition holds", () => {
    expect(one(sym("C"))).toMatchObject({ action: "HIGH_CONVICTION_ADD", sizeTier: "ADD_HALF", amountMinEur: 0, amountMaxEur: 0, ruleConfigVersion: SIGNAL_RULES.version });
    expect(one(sym("C", { fields: { ...sym("C").fields, productCatalyst: f(true, { carriedFrom: "2026-09-01" }) } })).action).not.toBe("HIGH_CONVICTION_ADD");
  });
  it("ADD with tier ADD_THIRD on a good entry without conviction", () => {
    expect(one(sym("A", { fields: noExec, score: { total: 18, state: "Setup met (>=18)" } }))).toMatchObject({ action: "ADD", sizeTier: "ADD_THIRD" });
    expect(one(sym("A", { fields: { ...sym("A").fields, epsBeat: f(null), guidanceRaised: f(null) } }))).toMatchObject({ action: "WATCH", sizeTier: "NONE" });
  });
  it("START_POSITION on an average entry, with the tier by strength", () => {
    expect(one(sym("S", { technicals: flatEntry }))).toMatchObject({ action: "START_POSITION", sizeTier: "FULL" });
    const noExecution = { ...sym("S").fields, epsBeat: f(false), guidanceRaised: f(false), insiderOrInstitutionalBuying: f(true) };
    expect(one(sym("S", { technicals: flatEntry, fields: noExecution }))).toMatchObject({ action: "START_POSITION", sizeTier: "STANDARD" });
    expect(one(sym("S", { technicals: flatEntry, fields: starterFields, score: { total: 18, state: "Setup met (>=18)" } }))).toMatchObject({ action: "START_POSITION", sizeTier: "STARTER" });
  });
  it("keeps the legacy total and evidenced maximum out of new entry eligibility", () => {
    for (const total of [7, 14, 15, 17, 18]) {
      for (const evidencedMax of [19, 20, 25]) {
        expect(one(sym("R", { score: { total, evidencedMax, state: "Watch" }, technicals: flatEntry }))).toMatchObject({ action: "START_POSITION", sizeTier: "FULL" });
      }
    }
  });
  it("unconfirmed or carried data keeps a start to a starter", () => {
    const carried = sym("S", { technicals: flatEntry, fields: { ...sym("S").fields, revenueAccelerating: f(true, { carriedFrom: "2026-09-20" }) } });
    expect(one(carried)).toMatchObject({ action: "START_POSITION", sizeTier: "STARTER", unconfirmed: true });
  });
  it("insufficient evidence is WATCH with no size and unconfirmed", () => {
    const s = one(sym("T", { fields: { revenueAccelerating: f(true) } }));
    expect(s).toMatchObject({ action: "WATCH", sizeTier: "NONE", amountMinEur: 0, amountMaxEur: 0, unconfirmed: true });
    expect(s.reasons[0]).toMatch(/Insufficient evidence/);
  });
  it("a rejection breaks the thesis of a held name and only watches a name that is not held", () => {
    const bad = { fields: { ...sym("X").fields, revenueDeclining: f(true) }, technicals: tech({ regime: "downtrend" }) };
    expect(one(sym("X", { ...bad, held: { valueEur: 400 } }))).toMatchObject({ action: "THESIS_BROKEN", sizeTier: "NONE" });
    expect(one(sym("X", bad))).toMatchObject({ action: "WATCH", sizeTier: "NONE" });
    expect(one(sym("X", { score: { total: 0, state: "Criteria broken" }, held: { valueEur: 400 } })).action).toBe("THESIS_BROKEN");
  });
  it("breaks the thesis for a held name with weak fundamentals and a downtrend", () => {
    const weak = { fields: { narrativeChanged: f(true), revenueAccelerating: f(null), epsBeat: f(false), guidanceRaised: f(null), productCatalyst: f(false), insiderOrInstitutionalBuying: f(null) }, technicals: tech({ regime: "downtrend" }), score: { total: 6, state: "Ignore" } };
    expect(one(sym("R", { ...weak, held: { valueEur: 400 } }))).toMatchObject({ action: "THESIS_BROKEN", sizeTier: "NONE", amountMaxEur: 0 });
    expect(one(sym("R", weak))).toMatchObject({ action: "WATCH", sizeTier: "NONE" });
  });
  it("holds a trend-only held name and watches an unheld name without a sufficient entry", () => {
    expect(one(sym("D", { held: { valueEur: 100 }, technicals: tech({ regime: "downtrend" }) }))).toMatchObject({ action: "HOLD", sizeTier: "NONE" });
    expect(one(sym("D", { technicals: tech({ regime: "downtrend" }) }))).toMatchObject({ action: "WATCH", sizeTier: "NONE" });
  });
  it("held never changes a buy action or tier", () => {
    for (const s of [sym("C"), sym("A", { fields: noExec, score: { total: 18, state: "Setup met (>=18)" } }), sym("S", { technicals: flatEntry })]) {
      expect(decision(one({ ...s, held: { valueEur: 300 } }))).toEqual(decision(one(s)));
    }
  });
  it("every action carries a tier that fits it, and CSPX_ALLOCATION is never produced", () => {
    const all = computeSignals(["A", "B", "C", "D", "E"].map((n, i) => sym(n, { score: { total: 14 + i * 2, state: "Watch" }, technicals: tech({ regime: (["pullback", "range", "uptrend", "downtrend", "pullback"] as const)[i] }) })), portfolio({ cashEur: 50 }));
    for (const s of all) expect(tierFits(s.action, s.sizeTier), `${s.symbol} ${s.action} ${s.sizeTier}`).toBe(true);
    expect(all.some((s) => s.action === "CSPX_ALLOCATION" || s.symbol === "CSPX")).toBe(false);
    expect(computeSignals([], portfolio()).length).toBe(0);
    expect(Object.values(TIERS_FOR_ACTION).flat().every((t) => (SIZE_TIERS as readonly string[]).includes(t))).toBe(true);
  });
});

describe("the portfolio is private context only", () => {
  const universe = [sym("C"), sym("A", { fields: noExec, score: { total: 18, state: "Setup met (>=18)" } }), sym("S", { technicals: flatEntry }), sym("T", { fields: { revenueAccelerating: f(true) } }), sym("D", { technicals: tech({ regime: "downtrend" }) })];
  it("the same inputs give the same action, tier, ratings and reasons with or without a baseline, whatever the cash", () => {
    const bare = computeSignals(universe, null).map(decision);
    expect(computeSignals(universe, portfolio()).map(decision)).toEqual(bare);
    expect(computeSignals(universe, portfolio({ cashEur: 0 })).map(decision)).toEqual(bare);
    expect(computeSignals(universe, portfolio({ cashEur: 1e6 })).map(decision)).toEqual(bare);
  });
  it("without a baseline every owner amount is 0", () => {
    for (const s of computeSignals(universe, null)) expect([s.amountMinEur, s.amountMaxEur]).toEqual([0, 0]);
  });
  it("with a baseline the owner band follows the tier as a share of cash", () => {
    expect(one(sym("C"), portfolio())).toMatchObject({ action: "HIGH_CONVICTION_ADD", amountMinEur: 150, amountMaxEur: 300 });
    expect(one(sym("S", { technicals: flatEntry, fields: starterFields, score: { total: 18, state: "Setup met (>=18)" } }), portfolio())).toMatchObject({ sizeTier: "STARTER", amountMinEur: 50, amountMaxEur: 100 });
    expect(one(sym("R", { held: { valueEur: 400 }, fields: { narrativeChanged: f(true), epsBeat: f(false), productCatalyst: f(false) }, technicals: tech({ regime: "downtrend" }), score: { total: 6, state: "Ignore" } }), portfolio())).toMatchObject({ action: "THESIS_BROKEN", amountMinEur: 0, amountMaxEur: 0 });
  });
  it("a band under the minimum is EUR 0 but keeps the action and tier", () => {
    expect(one(sym("A", { fields: noExec, score: { total: 18, state: "Setup met (>=18)" } }), portfolio({ cashEur: 100 }))).toMatchObject({ action: "ADD", sizeTier: "ADD_THIRD", amountMaxEur: 0 });
  });
  it("the position limit caps an owner band and notes it privately", () => {
    const capped = one(sym("H", { held: { valueEur: 740 } }), portfolio({ investedEur: 3000 }));
    expect(capped.action).toBe("HIGH_CONVICTION_ADD");
    expect(capped.amountMaxEur).toBeLessThanOrEqual(Math.floor((0.25 * 3000 - 740) / 0.75));
    expect(capped.ownerNotes.join()).toMatch(/Position limit/);
    expect(capped.reasons.join()).not.toMatch(/Position limit|EUR/);
  });
  it("deploy limit: owner bands stay within the share of cash, best signals first, and no action changes", () => {
    const all = computeSignals(["A", "B", "C", "D", "E", "F", "G", "H"].map((n) => sym(n, { technicals: flatEntry, fields: starterFields, score: { total: 18, state: "Setup met (>=18)" } })), portfolio());
    expect(all.reduce((n, s) => n + s.amountMaxEur, 0)).toBeLessThanOrEqual(600);
    expect(all.every((s) => s.action === "START_POSITION" && s.sizeTier === "STARTER")).toBe(true);
    expect(all.filter((s) => s.amountMaxEur === 0).map((s) => s.symbol)).toEqual(["G", "H"]);
  });
});

describe("determinism", () => {
  const universe = ["NVDA", "AMD", "MSFT", "CRWD", "NET"].map((n, i) => sym(n, { held: i % 2 ? { valueEur: 200 + i * 50 } : null, score: { total: 16 + i, state: "Watch" }, technicals: tech({ regime: i === 2 ? "downtrend" : "pullback", rsi14: 40 + i * 6 }) }));
  it("the same input twice gives identical output", () => {
    const a = computeSignals(universe, portfolio());
    expect(computeSignals(universe, portfolio())).toEqual(a);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
  });
  it("symbol order does not matter", () => {
    const base = computeSignals(universe, portfolio());
    for (let seed = 1; seed <= 20; seed++) {
      const shuffled = [...universe].sort((a, b) => ((a.symbol.charCodeAt(0) * seed) % 7) - ((b.symbol.charCodeAt(1) * seed) % 7) || a.symbol.localeCompare(b.symbol) * (seed % 2 ? 1 : -1));
      expect(computeSignals(shuffled, portfolio())).toEqual(base);
    }
    expect(computeSignals([...universe].reverse(), portfolio())).toEqual(base);
  });
  it("does not change its input", () => {
    const copy = JSON.stringify(universe);
    computeSignals(universe, portfolio());
    expect(JSON.stringify(universe)).toBe(copy);
  });
  it("cost basis is not an input: signals ignore it", () => {
    const p = portfolio();
    const withCost = universe.map((s) => (s.held ? { ...s, held: { ...s.held, costEur: 1 } } : s));
    expect(computeSignals(withCost as never, p)).toEqual(computeSignals(universe, p));
  });

  it("adds an event note to a buy action and leaves action, tier and other actions unchanged", () => {
    const s = sym("A", { score: { total: 19, state: "Watch" } });
    const plain = computeSignals([s], null)[0];
    const flagged = computeSignals([s], null, undefined, "Macro event risk: test.")[0];
    expect(flagged.action).toBe(plain.action);
    expect(flagged.sizeTier).toBe(plain.sizeTier);
    expect(flagged.reasons.includes("Macro event risk: test.")).toBe(plain.action !== "WATCH");
  });
});
