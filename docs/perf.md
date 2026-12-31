# Performance baseline

Measures time to first byte (TTFB), HTML/Flight payloads and route JavaScript for page requests. Script: `scripts/perf-probe.mjs`.

## Method

Run the standalone fixture build in one terminal:

```sh
npm run build
mkdir -p .next/standalone/.next/static .next/standalone/public
cp -R .next/static/. .next/standalone/.next/static/
cp -R public/. .next/standalone/public/
DATA_MODE=fixture RATE_LIMIT=off npm start
```

Run the probe and seeded loader test in another terminal:

```sh
node scripts/perf-probe.mjs --base http://localhost:3000 --runs 10
npx vitest run src/data/store-perf.test.ts scripts/perf-probe.test.ts
```

- URLs: home, dashboard, company NVDA, company AMD, track-record, methodology, stocks, ETF catalog, ETF fund SPY, ETF track record, owner data and owner horizons, each in `en` and `sk`.
- TTFB is the time until response headers arrive. Total includes the body.
- HTML bytes are the response body size. Flight bytes come from a separate RSC request. JS bytes sum the unique `/_next/static/` scripts referenced by the HTML for each route. Bytes are uncompressed. The status is the HTTP status of the response, so a 404 streamed inside an HTTP 200 response counts as 200 and fails a gated route. The report records failed Flight and JS asset fetches as status 0 violations.
- p50 and p95 use nearest rank. Status counts include 5xx; connection failures count as status 0.
- The first request per URL is reported as `cold`; p50/p95 cover the remaining (warm) runs, so use 2 or more runs. Runs of 1 give an empty warm set.
- Requests run one after another, so this measures latency, not load.
- The command exits with status 1 when a status, TTFB or byte ceiling is broken. The ETF ratings page must return 200 for anonymous visitors, a fund page 200 or 404, and the ETF track record and owner routes 401 or 404. Stock, company and track-record routes may return 401 or 404 when the target gates them. With `--fixture`, the CI probe requires 200 on those full pages and checks status and byte ceilings; TTFB remains in the report without failing CI. Owner and ETF track-record coverage in CI checks only the anonymous gate; their recorded bytes are the 404 shell. The CI probe runs the standalone fixture build with rate limiting off. `src/data/store-perf.test.ts` seeds 540 scores in local PGlite or the runner PostgreSQL test database and runs in `npm test`.
- Results depend on the caller's network. To split network from app time, run it once from inside the cluster (needs cluster write approval for a one-off Job; not done).
- The probe and k6 refuse `invest.filipcsupka.online` unless `ALLOW_PROD=1` is set. Do not use the override for load tests.

## k6 load test

Run this on a dedicated test node against a separate web instance backed by a copy of the database. Keep the test hostname and database separate from production. Set `DATA_MODE=fixture` for a local smoke test. Set `RATE_LIMIT=off` on the test web instance, or set `RATE_LIMIT_PAGES_PER_MIN` and `RATE_LIMIT_API_PER_MIN` high enough that the test measures page capacity rather than one k6 node's shared IP. Keep the limiter enabled for a separate rate-limit test. The k6 thresholds require zero 429s.

The default `perf/k6/tickers.txt` contains the 35 fixture symbols. For a copied database, export one published ticker per line to a file on the load node and pass its path as `TICKERS`. The file should match the target's universe; unknown tickers produce 404s. `OWNER_AUTH` may hold an `Authorization` header value such as `Basic ...` when the test target requires owner access. `REVALIDATE_TOKEN` must be the test instance's `INGEST_TOKEN`; the load profile sends one `POST /api/revalidate` for the `scores` tag at minute 17, while 100 extra VUs briefly increase traffic. The smoke profile does not purge.

```sh
# Local smoke: start the app separately with DATA_MODE=fixture, then run k6.
DATA_MODE=fixture RATE_LIMIT=off npm run dev
k6 inspect -e BASE_URL=http://localhost:3000 -e PROFILE=smoke perf/k6/load.js
BASE_URL=http://localhost:3000 PROFILE=smoke HEALTH_EXPECTED_STATUS=503 k6 run --summary-export /tmp/invest-k6-smoke.json perf/k6/load.js

# Dedicated load node: use only a test origin and its test token.
export BASE_URL=https://test.example.internal
export TICKERS=/path/to/test-tickers.txt
export REVALIDATE_TOKEN=...  # test instance token
export PROFILE=load
k6 inspect --include-system-env-vars perf/k6/load.js
k6 run --summary-export /tmp/invest-k6-load.json perf/k6/load.js
```

The smoke profile ramps from 1 to 5 VUs in one minute and assigns each VU a journey, covering all six journey types. It checks status, 429s, and response size. `/api/health` returns 503 in fixture mode without a database, so set `HEALTH_EXPECTED_STATUS=503` only for that local smoke; this exempts the built-in HTTP failure threshold while still checking every route's expected status. The load profile requires health 200 and ramps 0 to 50 to 200 to 500 VUs over 15 minutes, holds 500 for 10 minutes, then ramps down over two minutes. Load journey selection is 40% home/dashboard/company browsing, 25% scanner filters, 15% company/methodology/track record, 10% heatmap/ETF, 5% health, and 5% static assets. Each step has 1 to 5 seconds of think time. Scanner requests vary state, sector, F/T/M, sort, and `page=1..3`. The scanner serves up to 20 filtered, sorted ticker rows per page.

The script sends `Accept-Encoding: gzip` and checks every response for the expected status and size. The default decoded HTML limit is 25 million characters (`MAX_HTML_CHARS`); dashboard responses also have a 1 MiB compressed limit (`MAX_DASHBOARD_GZIP_BYTES`) when the server supplies both `Content-Encoding: gzip` and `Content-Length`. The revalidation response has a 64 KiB limit. The summary reports decoded body characters and any declared gzip length. If the server uses chunked transfer, use a network capture or proxy metrics to measure compressed dashboard bytes. Both profiles require no 429s or oversized responses. The load profile also requires HTTP failure rate below 0.5%, dashboard p95 below 1.5 s, company p95 below 800 ms, scanner p95 below 1.2 s, and health p99 below 500 ms.

During the run, record web pod RSS and restarts (`kubectl top pod` and `kubectl get pod`), Postgres CPU (`kubectl top pod`), and Postgres connection activity (`pg_stat_activity`). Capture event-loop lag and pool wait p95 from the test instance's instrumentation if available; these metrics are not exposed by the app today. Compare the minute before and after revalidation for 5xx, latency, readiness changes, and memory growth. Record the test image, database size, node resources, rate-limit setting, ticker count, and summary JSON with the result.

Local fixture smoke on 2026-11-09 used the standalone build, 1 to 5 VUs, and `RATE_LIMIT=off`. It made 65 requests; all 130 checks passed, with overall request p95 of 1.17 s and no 429s or oversized responses. Four health requests returned the expected 503 because the fixture app had no database. k6 counted those four in its built-in HTTP failure metric (4/65), while the explicit status checks passed. This smoke is a route check, not a capacity baseline.

## Baselines

### 2026-10-09 evening (before W2), from the owner's Mac, 3 requests per URL

| Page | TTFB |
|---|---|
| home | 1.2 to 2.4 s |
| dashboard | 0.7 to 2.0 s |
| company NVDA | 0.6 to 1.2 s (total 1.7 to 3.6 s) |
| track-record | about 1 s |
| methodology | 0.5 to 1.0 s |
| health | 0.15 to 0.28 s |

No 5xx seen in 33 requests or the last 400 web log lines.

### 2026-10-14 (after W2 shared pool, before W5), from a Mac, 5 runs per URL, all 200

| Path | TTFB p50 ms | TTFB p95 ms | Total p95 ms |
|---|---|---|---|
| /en | 818 | 1353 | 1604 |
| /en/dashboard | 731 | 2273 | 2355 |
| /en/company/NVDA | 406 | 620 | 1437 |
| /en/company/AMD | 455 | 706 | 991 |
| /en/track-record | 582 | 1283 | 1496 |
| /en/methodology | 501 | 1049 | 1074 |
| /sk | 481 | 549 | 662 |
| /sk/dashboard | 686 | 1492 | 1524 |
| /sk/company/NVDA | 614 | 1659 | 2392 |
| /sk/company/AMD | 357 | 502 | 1927 |
| /sk/track-record | 505 | 1200 | 1370 |
| /sk/methodology | 364 | 518 | 670 |

Five runs make p95 the slowest sample. Use 10 or more runs for a number to compare against.

### Owner routes on a seeded local database

The owner routes `/en/stocks`, `/en/company/NVDA`, `/en/etf` and `/en/dashboard` are measured on the standalone build with `DATA_MODE=db`, a seeded local Postgres and the owner's session cookie. Fixture mode bypasses `webCached`, so it cannot show cold, purged or warm states.

All times are milliseconds on loopback. TTFB is curl `time_starttransfer`, total is `time_total`.

| Route | Cold, `WEB_CACHE_WARM=off` (TTFB / total) | After warm-up (TTFB / total) | First hit after `POST /api/revalidate`, stale serve (TTFB / total) | Warm p50 (TTFB / total) | Warm p95 (TTFB / total) |
| --- | --- | --- | --- | --- | --- |
| `/en/stocks` | 129 / 176 | 132 / 175 | 7.4 / 12.7 | 8.0 / 13.4 | 15.1 / 31.5 |
| `/en/company/NVDA` | 132 / 177 | 136 / 177 | 8.0 / 11.3 | 7.9 / 12.2 | 24.5 / 38.7 |
| `/en/etf` | 122 / 203 | 133 / 210 | 7.3 / 35.6 | 6.4 / 30.5 | 11.2 / 37.5 |
| `/en/dashboard` | 85 / 155 | 93 / 148 | 3.9 / 13.1 | 8.7 / 35.9 | 25.3 / 170.8 |

The warm-up (`web_cache_warm`) takes 146 to 185 ms across the runs. The first request after a restart costs 85 to 136 ms TTFB with or without the warm-up; the loaders' statements account for 3 to 19 ms of it (table below). The first authenticated request in a process also runs schema-introspection statements of about 12 ms each, two on most routes and one on `/en/dashboard`.

`purgeWebCache` is a soft purge: the first request after `POST /api/revalidate` is served the old entry and one background read refreshes it. The "first hit after revalidate" column is therefore a stale serve, close to warm, and does not include loader cost. The background refresh costs 2.8 ms of statements on `/en/stocks` (`latestScores` 1.6, `publicHorizons` 1.0).

`/en/etf` and `/en/dashboard` stream: TTFB arrives before the uncached ETF loaders finish, so total is the figure that carries their cost.

#### Slowest loader per route

Statement time per request, summed per loader, from the Postgres statement log. Cold is the first request after a restart with `WEB_CACHE_WARM=off`. Warm is the mean over 20 requests.

| Route | Cold, ms per loader | Warm, ms per loader | Slowest loader |
| --- | --- | --- | --- |
| `/en/stocks` | `latestScores` 1.9, `publicHorizons` 1.0 | none, all cached | `latestScores`, `src/data/store.ts:47` |
| `/en/company/NVDA` | `latestScores` 2.9 | none, all cached | `latestScores`, `src/data/store.ts:47` |
| `/en/etf` | `etfCatalogList` 6.6, `etfTopRated` 4.4, `etfRatingSummary` 4.3, `latestScores` 1.9, `etfList` 1.8 | `etfCatalogList` 13.5, `etfRatingSummary` 9.8, `etfTopRated` 9.0, `etfList` 1.5 | `etfCatalogList`, `src/db/etf-catalog.ts:241` |
| `/en/dashboard` | `etfTopRated` 4.9, `latestScores` 2.2, `latestStateChanges` 1.9, `latestEtfBandChanges` 0.4 | `etfTopRated` 6.3, `latestEtfBandChanges` 0.2 | `etfTopRated`, `src/db/etf-catalog.ts:317`, called from `src/app/[locale]/(app)/dashboard/page.tsx:56` |

Other locations: `publicHorizons` `src/data/public-horizons.ts:14`, `latestStateChanges` `src/data/state-changes.ts:29`, `latestEtfBandChanges` `src/data/etf-state-changes.ts:36`, `etfRatingSummary` `src/db/etf-catalog.ts:277`, `etfList` `src/db/etf.ts:48`. The ETF loaders are not wrapped in `webCached`, so every `/en/etf` and `/en/dashboard` request pays them. The ETF statements of one request run concurrently, so a loader's own statement time rises under contention; the order of `etfCatalogList`, `etfRatingSummary` and `etfTopRated` holds in the 20-request means.

#### Method

1. `docker compose up -d db`, `npm run migrate`, then `DATA_MODE=db npm run build` against that database.
2. Owner account from `e2e/owner-seed.ts`, set in `OWNER_USER_IDS`; server on 127.0.0.1:3200 with `AUTH=on`, `RATE_LIMIT=off`, `OWNER_VIEW=on`, `MARKETS_VIEWS=on`; every request sends the owner's session cookie.
3. Cold: restart per route, first request. Each cold cell is the median of 3 restarts. After warm-up: restart with the warm-up on, wait for the `web_cache_warm` line, then the first request.
4. First hit after revalidate: one priming request, `POST /api/revalidate`, then the request; median of 5.
5. Warm: one priming request, then 25 sequential requests; p50 and p95 by nearest rank.
6. Loaders: `ALTER SYSTEM SET log_min_duration_statement=0` on the compose Postgres, statements mapped to loaders by their SQL text.

#### Limits

- Seed: 575 score rows (the 35 fixture instruments scored by `runDaily`, cloned to 540 `PF###` tickers), 220 bars per stored audit (6.5 kB average; the listing copy keeps 64), 1,500 rated ETF catalog listings, no ETF fund stats, no portfolio, no ideas.
- Locally the warm-up takes 146 to 185 ms; production `web_cache_warm` takes 11,316 ms. Local cold figures show the process and render floor, not the production cold cost, and production loader times cannot be read from them.
- Statement time excludes row transfer and JSON parsing in Node, so a loader's wall time is higher than its statement sum.
- Each cold cell is 3 samples; the warm and revalidate cells come from 25 and 5. The `/en/dashboard` warm p95 total of 170.8 ms is one slow request in 25.

## Proposed budget

Proposed from the baseline. Owner confirms. Measured with the script from a home or office network, 10 runs per URL.

| Page group | TTFB p50 | TTFB p95 | Status |
|---|---|---|---|
| home, company, track-record, methodology (cached, after W5) | 300 ms | 800 ms | all 200 |
| dashboard | 500 ms | 1200 ms | all 200 |
| stocks | | 1200 ms | 200 in fixture mode; 401 or 404 when gated |
| ETF ratings page, anonymous | | | 200 |
| ETF fund page, anonymous | | | 200 or 404 |
| ETF track record and owner routes, anonymous | | | 401 or 404 |
| any page | no 5xx over a 30 minute probe | | |

The probe applies the 300/800 ms page budget to home, company, track-record and methodology, the dashboard budget to dashboard, and the scanner p95 budget above to stocks. It checks warm runs only for TTFB; the status and byte limits apply to all routes.

| Fixture probe payload | Ceiling | Largest measured local value | Headroom |
|---|---:|---:|---:|
| HTML per route | 300,000 bytes | 260,563 bytes | 15% |
| Flight per route | 160,000 bytes | 139,561 bytes | 15% |
| JS per route | Route ceilings below | 665,613 bytes | About 5% |

The largest HTML and Flight payloads are the Slovak track record. In fixture mode it shows one expanded dated score snapshot with links to the other dates. In DB mode it shows 50 signals per page. With `ADVICE_OUTPUT=on`, as the CI probe runs, they are 261,663 and 139,731 bytes.

| Fixture route in each locale | Raw JS ceiling |
|---|---:|
| Home | 700,000 bytes |
| Dashboard, methodology, track record, stocks, ETF catalog, ETF fund SPY, ETF track record | 685,000 bytes each |
| Company NVDA, company AMD | 690,000 bytes each |
| Owner data, owner horizons (anonymous 404 shell) | 5,000 bytes each |

The probe uses the 1,000,000-byte scalar JS ceiling for paths outside this list. Each full-page ceiling is the measured route payload plus about 5% headroom, rounded up to 5,000 bytes. The owner ceilings apply to the anonymous 404 shell and do not measure an authenticated owner page.

| Fixture route group in each locale | Raw / gzip / Brotli JS (bytes) |
|---|---:|
| Home | 665,613 / 201,176 / 167,258 |
| Dashboard, ETF catalog, ETF fund SPY, ETF track record | 650,369 / 196,686 / 163,549 |
| Methodology | 650,369 / 196,664 / 163,618 |
| Company NVDA, company AMD | 652,484 / 197,309 / 164,183 |
| Track record | 651,619 / 197,022 / 163,912 |
| Stocks | 652,380 / 197,288 / 164,230 |
| Owner data, owner horizons (anonymous 404 shell) | 0 / 20 / 1 |

The home page loads the welcome motion layer after hydration through `next/dynamic`, so it is not in the HTML-referenced JS. The cold mobile coverage profile uses Chromium at 390 × 844 with 4× CPU throttling, then measures loaded static JS after network idle plus one second. V8 range coverage reports 59.7% unused on home (420,094 of 703,672 characters) and 61.2% on dashboard (328,821 of 537,266 characters). Module sources loaded after first paint count in coverage even when they are absent from the HTML-referenced JS payload above.

| 540-score PGlite listing loader | Ceiling | Measured local value |
|---|---:|---:|
| Duration | 500 ms | 20 ms |
| SQL queries | 2 | 2 |
| JSON payload | 2,000,000 bytes | 1,377,065 bytes |

The loader uses 64 bars per score in this seed. The duration ceiling leaves room for runner speed while catching a large regression. The payload ceiling leaves 45% headroom.

## Web pod 5xx count

Not collected here. It needs `kubectl logs` on the web pod, and this change did not touch the cluster. Run read-only: `kubectl -n invest logs deploy/web --since=24h | grep -c ' 5[0-9][0-9] '` and add the number with the date.

## W5 caching

The locale pages (`/en/...` and `/sk/...`) are partially prerendered: each has a prerendered static shell and streams the rest per request (`cacheComponents` in `next.config.ts`). The root redirect `/`, the unmatched-path handler, the Open Graph images and the API routes are dynamic and have no shell. The home, pricing and reset page bodies use `"use cache"` and refresh hourly through the default `cacheLife` profile. On every other locale page the body renders per request inside a Suspense boundary, and so do the app navigation, the app footer, page metadata, JSON-LD and analytics.

The origin is served without a shared cache in front of it, so marketing documents are not shared-cacheable: they keep the `private, no-store` rule Next sets for a page with per-request parts, and a request with a customer cookie gets `private, no-store` from the proxy. The home, pricing and reset HTML is the same for every viewer: the three pages read no cookie, header or query, and their per-request parts (metadata, JSON-LD, analytics) read deployment settings only. Browsers receive that metadata in the stream after the shell. HTML-limited crawlers, which Next detects by user agent (the default `htmlLimitedBots` list), skip the shell and receive blocking metadata in the head. Next marks the site card (`/{locale}/opengraph-image`) and the segment prefetches of marketing pages as shareable, so the proxy sends `x-request-id` and `server-timing` with page documents and `private, no-store` responses only.

The shared reads (`latestScores`, `instrumentUniverse`, `latestPortfolio`, `latestIdeas`) go through `webCached` in `src/data/web-cache.ts`: 300 s, tags `scores`, `ideas`, `portfolio`. A repeat hit does not query Postgres. The cache in the Next server is in process memory (see Cold start below); unit tests and jobs go through `unstable_cache`.

- Purge: `POST /api/revalidate` with `Authorization: Bearer $INGEST_TOKEN`, optional body `{"tags":["scores"]}`. The scan and ideas ingest routes purge their tag after a successful write.
- Only viewer-independent reads are wrapped. Anything that reads a session, cookie or header must not use `webCached`; a test checks the store files for `headers()` and `cookies()`.
- Warm: `POST /api/warm` with `Authorization: Bearer $INGEST_TOKEN` runs `warmWebCaches()` and answers once the shared reads hold the current data, or 503 when a read failed.
- `src/jobs/daily.ts` writes to Postgres directly, then calls `POST /api/revalidate` with `{"tags":["scores","portfolio"]}` and, after a successful purge, `POST /api/warm` (30 s timeout), so the first visitor after the purge reads memory. It is best effort: unset env logs one line and skips, a failed call logs and never fails the job. Without a purge, a new score date shows within 300 s.
  - Env the daily CronJob needs: `INGEST_TOKEN` (same secret the web pod uses) and `INGEST_BASE_URL` (`WEB_BASE_URL` is accepted too), for example `http://web.invest.svc.cluster.local:3000`. Not added to the manifests yet; that is an infra change.
- The cache is per pod (process memory). A purge reaches only the pod that receives the request, so this is valid for 1 web replica. With more replicas, the other pods serve stale data for up to 300 s, and the purge needs a shared cache handler or a call per pod.
- When no database pool exists (`DATABASE_URL` unset), the loaders skip the cache so the empty result is not kept for 300 s.
- Ingest routes that purge: scan (`scores`), ideas (`ideas`). `universe` and `judge-input` are GET-only reads, `research`, `extraction-runs`, `gate` and `ai-budget` write tables no cached loader reads, and `portfolio-baseline` writes `portfolio_baseline`, which `latestPortfolio` does not read (it reads `portfolio_snapshots`), so none purge.
- `purgeWebCache` logs `cache_purge_failed` when `revalidateTag` throws; `/api/revalidate` reads at most 1 KB of body.

## Cold start (2026-11-10)

The owner saw about 9 s to open a page with a cold cache. Read-only `EXPLAIN (ANALYZE, BUFFERS)` on production, same day, private mode (`EODHD_PRIVATE_USE=on`, `SCORE_EXTENDED=on`), 2,230 score rows, 515 on the latest date:

| Read | Time | Shared buffers |
|---|---|---|
| `latestScores` (320 bars per name) | 8.9 s | 27,449 |
| `latestScoreSummaries` (no bars) | 2.9 s | 25,124 |
| `scoreHistory` (track record, no bars) | 4.5 s | 24,960 |
| page-row filter alone (`audit ? 'scanRunId' OR audit ? 'agreement'`) | 2.3 s | 15,084 |
| same `DISTINCT ON` with no filter | 3 ms | 1,248 |

The filter detoasted every stored audit (about 13 kB compressed each), and the listing reads then detoasted the full audit again for the payload.

Changes:

- Migration 137 adds generated columns to `score_results`: `has_scan_run`, `has_agreement` (the two key tests) and `listing_audit` (the audit with the last 64 bars). `pageScoreRow` uses the booleans, and partial indexes on `(ticker, as_of DESC)` match both modes. The listing reads use `listing_audit`; only `scoreForTicker` (one company) reads the full audit.
- Migration 146 adds `streak_hits` (rule id, matched and unknown for each rule hit) to `score_results`. `ruleStreaks` reads it instead of the full audit.
- `latestScores` keeps 64 bars per name, enough for the heatmap 3m change and the scanner floor. `latestScoreSummaries` is the same cached read with the bars removed, so one query serves both. `scoreHistory` (track record) is now cached too.
- In the Next server, `webCached` keeps entries in process memory (64 MB serialized budget, oldest dropped first). Concurrent misses share one loader call. An entry older than 300 s, or purged, is served once more while one background read replaces it. A failed background read keeps the old entry.
- `purgeWebCache` marks entries stale instead of dropping them, so the post-daily purge does not send every visitor to Postgres at once.
- `register()` in `src/instrumentation.ts` starts `warmWebCaches()` in the background at server start, and `POST /api/warm` runs it after the daily purge. It fills scores, instrument universe, portfolio, rule streaks, public horizons, shortlist, public and owner model portfolios, state changes and ETF band changes, and waits for the refreshes it started. Then it fills share counts for the current tickers and the current signals for the latest score date and held symbols, keyed by those fresh values. At server start it is not awaited and logs `web_cache_warm` or `web_cache_warm_failed`. `WEB_CACHE_WARM=off` skips it there. Per-ticker reads (company page, dataset freshness) fill on first visit.

Same SQL on a local PGlite copy of the production rows (median of 3, PGlite is single-process WASM, so compare the ratio, not the absolute numbers):

| Read | Before | After | Payload before / after |
|---|---|---|---|
| `latestScores` | 522 ms | 41 ms | 16.6 MB / 4.7 MB |
| `scoreHistory` | 310 ms | 95 ms | 7.7 MB / 7.7 MB |
| `scoreForTicker` | | 1 ms | one row |

Migration 137 took about 1 s on that copy. It rewrites `score_results` once. After deploy, re-run the production `EXPLAIN` above against the new SQL to get the real numbers.
