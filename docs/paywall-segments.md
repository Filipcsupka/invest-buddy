# Paywall segments

The markers identify sections of a page that belong to the free or the paid tier. `<PaywallSegment id="...">` reads the viewer's tier and applies the entry for that id in `src/config/tiers.ts`. The ids live in `src/paywall/segments.ts`. The full reasoning, the competitor evidence and the free depth numbers are in `docs/tier-map.md`.

The owner sees paid segments with a small "Paid" badge. `?view=free` previews the free tier for the owner.

## Investor paths and plans

| Path | Plan | Price | Opens |
| --- | --- | --- | --- |
| Market overview | Free | Free | ETF ratings, the ETF catalog and fund pages, indices, the economy page, the calendar and the method |
| Active investor | Plus or a 14-day trial | 9.90 EUR a month or 99 EUR a year | Everything in Free, plus stock scores, the stock screen, shortlist, company pages, heat map, track record, portfolio, insiders, screener, news and congress |

Prices in `src/app/[locale]/pricing/plans.ts` include VAT. Plus grants use `scripts/grant-entitlement.ts --tier plus` while checkout is closed. The owner sees every area enabled by its feature flag and gets no path cards.

### Access by route in stored data mode

The proxy and pages enforce access. The route matrix is in `src/proxy.test.ts`. Page tests cover the ETF catalog, fund pages and tabs, market pages and the dashboard.

| Route | Visitor | Free account | Plus or trial | Owner |
| --- | --- | --- | --- | --- |
| `/dashboard` | Sample stock screen, macro calendar, SEC figures and plans | Paths, ETF block and macro calendar | Portfolio, stocks and ETF blocks | Portfolio, stocks and ETF blocks |
| `/stocks`, `/company/*`, `/heatmap`, `/track-record`, `/insiders` | Sign-in | Plus preview | Open | Open |
| `/screener`, `/news`, `/congress` | Sign-in | Plus preview | Open | Open |
| `/etf`, `/etf/fund/*` | Open | Open | Open | Open |
| `/indices`, `/economy`, `/calendar` | Open | Open | Open | Open |
| `/etf/[symbol]`, `/etf/track-record` | Sign-in | Owner only | Owner only | Open |
| `/methodology`, `/pricing`, legal pages | Open | Open | Open | Open |

`canOpenFunds` opens the ETF catalog and fund pages for every viewer, including the owner's free preview. With `MARKETS_VIEWS` on, every viewer can open indices, the economy page, the calendar and fund data tabs.

`canSeeStockData` limits stored stock pages and dashboard stock blocks to the owner, Plus and trial. Fixture mode with private use off opens the checked-in sample universe for local runs and the e2e suite (`stockRoutesGated`).

ETF pick pages and the ETF track record contain the owner's research. `etfPickOwnerView` restricts those pages and pick details shown on the public ETF catalog and fund pages to the owner (ADR-001).

## Segment ids and tiers

| Segment id | Page | What it shows | Tier | Legal gate |
| --- | --- | --- | --- | --- |
| `scanner-rows-full` | Scanner | Result rows, every ticker | free | None |
| `scanner-filters-advanced` | Stocks | Source and held filters, sorting by company data, technical score, evidence coverage, verdict, ticker or sector | paid, lock | None |
| `scanner-streak` | Scanner | Rules-met streak in days, gained and lost counts, change presets | paid, lock | None |
| `insiders-history` | Insiders | Events older than the free window (180 days) | paid, depth-limited | `INSIDERS_PAGE` |
| `score-history` | Company | Total score by scan day, parts and state | paid, depth-limited (90 days free) | None |
| `idea-card` | Company | Action, size tier, rationale, setup, plan and evidence | paid, lock | `ADVICE_OUTPUT` |
| `ideas-list` | Ideas | The ideas list | paid, lock | `ADVICE_OUTPUT` and `IDEAS_PAGE` |
| `portfolio-performance` | Portfolio | Indexed return, benchmark chart and performance figures | free | None |
| `portfolio-weights` | Portfolio | Position weights | free | None |
| `track-record-periods` | Track record | By-period table | free | None |
| `track-record-signals` | Track record | Dated signals and forward returns | free | None |
| `track-record-history` | Track record | Historical score snapshots and ticker details | free | None |
| `track-record-worst` | Track record | The weakest stored outcomes | free | None |
| `track-record-benchmark` | Track record | Benchmark chart | free | None |
| `sizing-matrix`, `sizing-cash`, `sizing-add`, `sizing-example` | Sizing | Tier percentages, cash bands, add and reduce rules, worked example | free | `ADVICE_OUTPUT` |

Features that are not page markers yet (ids in `FEATURES` in `src/config/tiers.ts`): `discovery-list` (paid), `saved-screens` (paid, free count), `watchlist` (paid, free count), `alerts-daily` (paid, free count), `alerts-weekly` (free) and `csv-export` (paid).

The ETF catalog and indices page show a Plus card for stock scores to viewers without stock access. Stock pages require Plus, trial or owner access before their internal segments render. Owner sections (`/owner-allocation`, `/owner/research`) have no tier and stay behind `OWNER_VIEW`.

## Legal gates come first

`ADVICE_OUTPUT`, `OWNER_VIEW` and `IDEAS_PAGE` apply before any tier check, and `admin` does not bypass them. With `ADVICE_OUTPUT` off, `/sizing` and `/ideas` return 404 and the idea card shows only the rule state and evidence, for every tier. `docs/wording-gate.md` lists what the flag holds back. ADR-001 limits public output to informational screening: a tier must not turn the wording into personal investment advice, and no owner EUR amount is ever public.

## Pages and routes

- `/scanner` redirects to `/stocks`. The stock route needs Active or owner access. Filtered URLs and `?view=` previews are not in the sitemap.
- On Stocks, the owner can filter by Guide score out of 25, filter or sort by F, T and M, and see the Core rules column.
- `/pricing` shows Free and Plus with prices, a VAT note and tables for area access and stock features. The stock comparison reads from `src/config/tiers.ts`. Plus shows "Opens soon" and links to the waitlist.
- Locked text is not in the HTML for a free viewer, so crawlers see the free version.

## Adding a segment

Add the id to `src/paywall/segments.ts` and its tier to `src/config/tiers.ts` (a missing tier fails `tsc`), wrap the section in `PaywallSegment`, add a teaser line in `src/i18n/tier-messages.ts`, and for a paid id add a row in `src/i18n/pricing-messages.ts` (`src/i18n/pricing-messages.test.ts` fails without it). Update the table above.
