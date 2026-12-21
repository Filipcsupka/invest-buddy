#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const PATHS = ["", "/dashboard", "/company/NVDA", "/company/AMD", "/track-record", "/methodology", "/stocks", "/etf", "/etf/fund/SPY", "/etf/track-record", "/owner/data", "/owner/horizons"];
export const LOCALES = ["en", "sk"];
export const PRODUCTION_HOST = "invest.filipcsupka.online";
export const BUDGET = {
  standardP50Ms: 300, standardP95Ms: 800, dashboardP50Ms: 500, dashboardP95Ms: 1200, stocksP95Ms: 1200,
  htmlBytes: 1_000_000, flightBytes: 600_000, jsBytes: 1_000_000,
  jsBytesByRoute: {
    "/": 800_000,
    "/dashboard": 780_000,
    "/company/NVDA": 785_000,
    "/company/AMD": 785_000,
    "/track-record": 785_000,
    "/methodology": 780_000,
    "/stocks": 785_000,
    "/etf": 780_000,
    "/etf/fund/SPY": 780_000,
    "/etf/track-record": 780_000,
    "/owner/data": 5_000,
    "/owner/horizons": 5_000,
  },
};

export function assertSafeBase(base, allowProd = process.env.ALLOW_PROD === "1") {
  const url = new URL(base);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || (url.pathname !== "/" && url.pathname !== "") || url.search || url.hash) {
    throw new Error("Base must be an HTTP origin without credentials, path, query or fragment");
  }
  const host = url.hostname.replace(/\.$/, "").toLowerCase();
  if ((host === PRODUCTION_HOST || host.endsWith(`.${PRODUCTION_HOST}`)) && !allowProd) {
    throw new Error(`Refusing production host ${PRODUCTION_HOST}; set ALLOW_PROD=1 to override`);
  }
  return url.origin;
}

export function urlList(base) {
  const root = base.replace(/\/+$/, "");
  return LOCALES.flatMap((l) => PATHS.map((p) => `${root}/${l}${p}`));
}

export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1];
}

export function summarize(samples) {
  const ok = samples.filter((s) => s.status > 0);
  const ttfb = ok.map((s) => s.ttfbMs);
  const total = ok.map((s) => s.totalMs);
  const htmlBytes = ok.map((s) => s.htmlBytes);
  const status = {};
  for (const s of samples) status[s.status] = (status[s.status] ?? 0) + 1;
  const r = (n) => (n === null ? null : Math.round(n * 10) / 10);
  return {
    n: samples.length,
    status,
    ttfbP50: r(percentile(ttfb, 50)),
    ttfbP95: r(percentile(ttfb, 95)),
    totalP50: r(percentile(total, 50)),
    totalP95: r(percentile(total, 95)),
    htmlBytesP95: percentile(htmlBytes, 95),
  };
}

function responseStatus(status, body) {
  return status === 200 && body.includes("NEXT_HTTP_ERROR_FALLBACK;404") ? 404 : status;
}

async function sample(url) {
  const t0 = performance.now();
  try {
    const res = await fetch(url, { redirect: "manual", headers: { "user-agent": "investbuddy-perf-probe" } });
    const ttfbMs = performance.now() - t0;
    const body = Buffer.from(await res.arrayBuffer());
    const html = body.toString("utf8");
    return { status: responseStatus(res.status, html), ttfbMs, totalMs: performance.now() - t0, htmlBytes: body.byteLength, body: html };
  } catch {
    return { status: 0, ttfbMs: 0, totalMs: performance.now() - t0, htmlBytes: 0, body: "" };
  }
}

async function routeBytes(url, html, assets) {
  let flightStatus = 0;
  let flightBytes = 0;
  try {
    const response = await fetch(url, { headers: { rsc: "1", accept: "text/x-component", "user-agent": "investbuddy-perf-probe" } });
    flightStatus = response.status;
    flightBytes = (await response.arrayBuffer()).byteLength;
  } catch {
    flightStatus = 0;
  }
  const paths = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^" ]+\.js(?:\?[^" ]*)?)"/g)].map((match) => match[1]))];
  let jsBytes = 0;
  let jsStatus = 200;
  for (const path of paths) {
    try {
      if (!assets.has(path)) {
        const asset = await fetch(new URL(path, url), { headers: { "user-agent": "investbuddy-perf-probe" } });
        if (!asset.ok) {
          jsStatus = 0;
          continue;
        }
        assets.set(path, (await asset.arrayBuffer()).byteLength);
      }
      jsBytes += assets.get(path);
    } catch {
      jsStatus = 0;
    }
  }
  return { flightStatus, flightBytes, jsStatus, jsBytes, jsFiles: paths.length };
}

export function violations(results, fixture = false) {
  const failures = [];
  for (const [path, result] of Object.entries(results)) {
    const route = path.replace(/^\/(en|sk)/, "") || "/";
    const statuses = [result.cold.status, ...Object.entries(result.warm.status).flatMap(([status, count]) => Array(count).fill(Number(status)))];
    const gated = route.startsWith("/etf") || route.startsWith("/owner/");
    const allowed = gated ? [401, 404] : !fixture && (route === "/stocks" || route.startsWith("/company/") || route === "/track-record") ? [200, 401, 404] : [200];
    if (statuses.some((status) => !allowed.includes(status))) failures.push(`${path}: unexpected status ${statuses.join(",")}`);
    const served = statuses.includes(200);
    if (!fixture && served && result.warm.n && result.warm.status[200] === result.warm.n) {
      const p50 = route === "/dashboard" ? BUDGET.dashboardP50Ms : route === "/stocks" ? null : BUDGET.standardP50Ms;
      const p95 = route === "/dashboard" ? BUDGET.dashboardP95Ms : route === "/stocks" ? BUDGET.stocksP95Ms : BUDGET.standardP95Ms;
      if (p50 !== null && result.warm.ttfbP50 > p50) failures.push(`${path}: TTFB p50 ${result.warm.ttfbP50} ms > ${p50} ms`);
      if (result.warm.ttfbP95 > p95) failures.push(`${path}: TTFB p95 ${result.warm.ttfbP95} ms > ${p95} ms`);
    }
    if (!(gated ? [200, 401, 404] : [200]).includes(result.flightStatus)) failures.push(`${path}: Flight status ${result.flightStatus}`);
    if (result.jsStatus !== 200) failures.push(`${path}: JS asset status ${result.jsStatus}`);
    if (Math.max(result.cold.htmlBytes, result.warm.htmlBytesP95 ?? 0) > BUDGET.htmlBytes) failures.push(`${path}: HTML exceeds ${BUDGET.htmlBytes} bytes`);
    if (result.flightBytes > BUDGET.flightBytes) failures.push(`${path}: Flight ${result.flightBytes} bytes > ${BUDGET.flightBytes} bytes`);
    const jsCeiling = BUDGET.jsBytesByRoute[route] ?? BUDGET.jsBytes;
    if (result.jsBytes > jsCeiling) failures.push(`${path}: JS ${result.jsBytes} bytes > ${jsCeiling} bytes`);
  }
  return failures;
}

export async function probe(base, runs) {
  base = assertSafeBase(base);
  if (!Number.isInteger(runs) || runs < 1) throw new Error("Runs must be a positive integer");
  const results = {};
  const assets = new Map();
  for (const url of urlList(base)) {
    const samples = [];
    for (let i = 0; i < runs; i++) samples.push(await sample(url));
    const { body, ...cold } = samples[0];
    const bytes = await routeBytes(url, body, assets);
    results[new URL(url).pathname] = { cold, warm: summarize(samples.slice(1)), ...bytes };
  }
  return results;
}

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : fallback;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = arg("--base", process.env.BASE_URL || "http://localhost:3000");
  const runs = Number(arg("--runs", "10"));
  const out = arg("--out", "");
  const fixture = process.argv.includes("--fixture");
  const results = await probe(base, runs);
  const failures = violations(results, fixture);
  const report = { base, runs, at: new Date().toISOString(), results, failures };
  const text = JSON.stringify(report, null, 2);
  if (out) writeFileSync(out, text + "\n");
  console.log(text);
  if (failures.length) process.exitCode = 1;
}
