# Web assessment and go-live tasks

The web was assessed in four independent lanes: competitor sites, the live site as a visitor, code and speed on the fixture build, and open-source reference repositories. This file holds the conclusions and the go-live task list. Task status is kept in the task table at the end.

The baseline summary, the competitor comparison and the speed baseline are baseline evidence: they describe the site the assessment measured, before the tasks. A Current state line or column in each part describes this branch.

## Baseline summary

- Speed is already good where it can be measured. Live LCP is 0.3 to 0.5 s on desktop and under 1 s on a phone with slow 4G and a 4× slower CPU. Warm fixture TTFB is 3 to 90 ms. The remaining speed work is payload size and rendering mode: every route ships about 745 KB of raw JavaScript, track record sends 659 KB of HTML, and 33 of 40 localized pages render dynamically.
- The weakest part is clarity and trust. Home and pricing describe different plans, the home sign-up form has invisible labels in light theme, 12 of 16 sidebar links lead a visitor to the same near-empty lock card, the visitor dashboard is a third price list, and a public sizing page with EUR amounts conflicts with ADR-001.
- Competitors with app pages all offer ticker search, a stock page with section navigation, and a screener table that shows results first. InvestBuddy leads on a published rule set, stored values per rule, Slovak copy, no consent banner and no urgency.
- Normal browsing can hit the page rate limit: one page view costs 9 to 16 counted requests because link prefetches and font files are counted.

Current state:

- Speed: every locale page has a prerendered shell and streams the rest. On the fixture build a route ships 660 to 675 KB of raw JavaScript and the largest HTML is the Slovak track record at about 266 KB.
- Clarity and trust: home, pricing and the visitor dashboard describe the same three plans. The home form labels use the ink colour. A locked area opens a preview page with the plan that opens it. `/sizing` is owner-only.
- Product: ticker search, company section tabs, a results-first stock screen, a sector treemap and a browser watchlist are in place.
- Rate limit: font files bypass the proxy, footer, legal and language links do not prefetch, router fetches count in their own bucket, and documents plus router fetches share one aggregate budget of the page allowance plus 10% per client. Each link prefetches at most once per page.

## Owner decisions

| Topic | Decision |
| --- | --- |
| Plan model | Three plans: Free, Passive (ETFs and markets) and Plus (stock area). Home copy follows pricing. |
| `/sizing` | Hidden from visitors: out of the sitemap and the visitor sidebar, owner-only in code. |
| Score presentation | Public pages lead with the two scores out of 10, as the methodology does. |
| Public vocabulary | Rule-state words: Conditions met, Watching, Waiting, Not now, Criteria broken, Not enough data. The methodology page maps verdicts to rule states. |
| Sidebar | The "Coming later: My portfolio (connect your broker)" item is removed. The Indices group joins Markets. |
| New features | Ticker search with Cmd/Ctrl+K on a native dialog, a sector treemap heat map, and a watchlist stored in the browser. |
| Rendering | Full migration to Next Cache Components. |
| Not approved | SEC-only public pages. |

## Competitor comparison

Sites opened: Finviz, Simply Wall St, Stock Rover, TipRanks, Seeking Alpha, Danelfin, Koyfin, TradingView, Zacks, Morningstar, Alocano and Fundamenty.cz.

| Area | Competitor pattern | InvestBuddy baseline | Current state | Task |
| --- | --- | --- | --- | --- |
| First screen | One promise and one action; Finviz shows data at once | Long home page: 13,090 px desktop, 2,945 words, the most text of eight measured homes | Hero, one score walkthrough, SEC rows, track-record format, plans, FAQ and a sign-up close | WA-05 |
| App entry for a visitor | Real layout visible with locked values (Morningstar, Seeking Alpha, Alocano) | Generic lock card with an empty preview box | A preview page per locked area with the plan that opens it. Every locked area shows its own sample view | WA-07, WA-08 |
| Search | Ticker search in the header everywhere | None | Cmd/Ctrl+K dialog with tickers and pages, in the sidebar and the top bar | WA-20 |
| Stock page | Tabs or a section rail | About ten stacked sections, no anchors | Sticky section tabs with anchors | WA-13 |
| Screener | Results first, sortable columns, URL filters | Snapshot view, filters above results | Results first, a compact filter bar, filters and sort in the URL | WA-14 |
| Heat map | Sector treemap (Finviz) | Bento grid | Sector treemap coloured by rule state. Tiles are sized by market cap for the owner and by annual SEC revenue for every other viewer | WA-21 |
| Watchlist | Free in most products | Not built | Stored in the browser: a star on company pages and stock rows, a page filter and a saved list on the stock screen | WA-22 |
| Method | Factor grades, weights mostly hidden | Full rules and thresholds, but long paragraphs | Full rules and thresholds, a five-line opening and lists | WA-06 |
| Language | English only, Czech at Alocano and Fundamenty.cz | English and Slovak | English and Slovak | WA-11 |

## Speed baseline

Baseline evidence. Fixture build, Next 16.5.1 standalone, `node scripts/perf-probe.mjs --fixture`. Warm values are p95 of 20 runs.

| Route | Warm TTFB p95 | HTML | Flight | Raw JS |
| --- | ---: | ---: | ---: | ---: |
| /en | 3.7 ms | 196,218 B | 104,506 B | 759,557 B |
| /en/dashboard | 34.7 ms | 98,065 B | 50,086 B | 744,143 B |
| /en/company/NVDA | 28.3 ms | 170,814 B | 93,553 B | 747,025 B |
| /en/track-record | 90.6 ms | 658,899 B | 359,692 B | 745,367 B |
| /en/stocks | 71.3 ms | 192,129 B | 101,409 B | 746,154 B |
| /en/methodology | 8.3 ms | 100,772 B | 55,428 B | 744,143 B |

Known contributors: a 99,759 B shared chunk carrying both EN and SK dictionaries into the loading and error screens; 46,588 B of welcome-only CSS in the shared sheet; per-call `Intl` formatter construction; full row presentation before slicing on stocks and dashboard; the app footer reading scores only for a sample label; no Suspense boundaries and two `loading.tsx` files.

Current state, same probe with 10 runs on this branch:

| Route | HTML | Flight | Raw JS |
| --- | ---: | ---: | ---: |
| /en | 97,211 B | 50,244 B | 674,840 B |
| /en/dashboard | 102,463 B | 52,606 B | 659,596 B |
| /en/company/NVDA | 168,854 B | 90,410 B | 664,535 B |
| /en/track-record | 260,874 B | 140,271 B | 660,846 B |
| /en/stocks | 209,588 B | 108,484 B | 665,029 B |
| /en/methodology | 127,130 B | 70,564 B | 659,596 B |

Budgets and the measurement method are in `docs/perf.md`.

## Speed targets for go-live

- Cache Components on: shared shells prerendered, viewer and licence checks inside dynamic holes.
- Shared JavaScript reduced by removing the dictionary chunk from status screens; per-route raw JS budgets in `docs/perf.md` lowered to the new measurement plus about 5%.
- Track record HTML under 300 KB on the fixture build.
- No route renders a blank screen while waiting: a skeleton or streamed section on every app route.
- Normal browsing never returns 429: fonts and prefetches are not counted against the page limit.

Current state: the fixture build meets all five. The origin has no shared cache in front of it, and the live rate limits are not measured.

## Tasks

Wave 2 runs in parallel on separate file sets. Wave 3 wires pages after wave 2 lands.

| ID | Task | Definition of done | Main files | Wave | Status |
| --- | --- | --- | --- | --- | --- |
| WA-01 | Home sign-up form readable | Labels use `--ink` in light and dark; form fits its card at 360 px; mobile overflow spec covers it | `src/components/welcome/welcome.module.css`, `src/components/auth/auth.module.css`, `e2e/mobile-overflow.spec.ts` | 2 | done |
| WA-02 | One plan story | Home plan block, scanner section, FAQ, trial line and identity copy match the three-plan pricing in EN and SK; no claim that Free includes the stock scanner | `src/i18n/welcome-messages-story.ts`, `src/i18n/welcome-messages.ts`, `src/i18n/identity-messages.ts`, `src/components/landing/tier-rows.ts`, `src/components/welcome/story.tsx` | 2 | done |
| WA-03 | One score model on home | Home sample scoreboard and walkthrough use the two scores out of 10 | `src/components/welcome/story-visuals.tsx`, `src/i18n/welcome-messages-story.ts` | 2 | done |
| WA-04 | One public vocabulary | Public pages use rule-state words; methodology has a verdict to rule-state mapping table | `src/i18n/messages.ts`, `src/components/method.tsx` | 2 | done |
| WA-05 | Shorter home | About six sections: hero, one score walkthrough, SEC rows, track-record format, plans in three lines linking to pricing, FAQ | `src/components/welcome/*`, `src/i18n/welcome-messages-story.ts` | 2 | done |
| WA-06 | Readable methodology | Five-line "how to read a score" opening, long paragraphs split into lists, gated button labelled for visitors | `src/app/[locale]/(marketing)/methodology/page.tsx`, `src/components/method.tsx`, `src/i18n/messages.ts` | 3 | done |
| WA-07 | Lock pages show the product | Each locked area renders its own sample view with the tier chip in place | `src/app/[locale]/(app)/plus-preview/page.tsx`, `src/components/tier-lock.tsx`, `src/components/preview/area-samples.tsx`, `src/i18n/preview-messages.ts` | 3 | done |
| WA-08 | Visitor dashboard | Visitor sees sample scoreboard, macro calendar and SEC rows first, plans as one row linking to pricing, own description | `src/app/[locale]/(app)/dashboard/page.tsx`, `src/components/dashboard/*`, `src/i18n/messages.ts` | 3 | done |
| WA-09 | Sidebar order and names | Method and plans directly under Dashboard for visitors; one name per page (Stock screen, Sector map, Market lists); broker item removed; Indices under Markets; `DESIGN.md` area rule updated | `src/components/nav.tsx`, `src/components/nav-links.tsx`, `src/i18n/messages.ts`, `DESIGN.md` | 3 | done |
| WA-10 | Sizing hidden from visitors | `/sizing` absent from sitemap and visitor sidebar, owner-only in proxy, tests updated | `src/app/sitemap.ts`, `src/proxy.ts`, `src/components/nav.tsx` | 3 | done |
| WA-11 | Copy and numbers | SK plurals, non-breaking spaces before units, consistent glossary names, data-source status says what is shown | `src/i18n/*`, `docs/glossary.md` | 2 | done |
| WA-12 | Mobile header and contrast | One-row top bar under 900 px; disclaimer text and focus ring pass AA in practice | `src/components/nav-top.tsx`, `src/components/nav-top.module.css`, `src/app/globals.css` | 3 | done |
| WA-13 | Company page sections | Sticky section tabs (Overview, Rules, Chart, History, Filings, Sources) with anchors | `src/app/[locale]/(app)/company/[ticker]/page.tsx`, new client tab component | 3 | done |
| WA-14 | Stocks results first | Results table above the fold, filters in a compact bar with URL state | `src/app/[locale]/(app)/stocks/*` | 3 | done |
| WA-15 | Sign-in and 404 context | Redirected visitor sees which page they asked for and which plan opens it | `src/app/[locale]/(marketing)/sign-in/page.tsx`, `src/app/[locale]/not-found.tsx` | 3 | done |
| WA-16 | Rate limit spared by normal browsing | Proxy ignores `/fonts/`; footer, legal and language links do not prefetch; gated links do not prefetch for visitors | `src/proxy.ts`, `src/components/nav*.tsx` | 2 | done |
| WA-17 | Cache Components | `cacheComponents` on; public shells prerendered; viewer, licence and owner checks inside dynamic holes; no viewer data shared | `next.config.ts`, `src/app/**`, `src/data/**` | 2 | done |
| WA-18 | Shared JS and CSS trims | Status screens use a small EN/SK status module; welcome-only CSS leaves the shared sheet; `next/font/local` with fallback metrics; budgets in `docs/perf.md` updated from a new probe | `src/i18n/index.ts`, `src/app/[locale]/{loading,error,not-found}.tsx`, `src/app/global-error.tsx`, `src/app/globals.css`, `docs/perf.md` | 2 | done |
| WA-19 | Server work trims | Footer skips score reads; reused `Intl` formatters; stocks and dashboard format visible rows only; parallel independent reads; compact chart points; track record paged under 300 KB HTML; Suspense skeletons on app routes | `src/components/nav.tsx` (footer), `src/i18n/index.ts`, `src/components/chart*.tsx`, `src/components/view-model.ts`, `src/app/[locale]/(app)/**` | 2 | done |
| WA-20 | Ticker search | Cmd/Ctrl+K and a sidebar/top bar trigger open a native dialog listing universe tickers and pages; keyboard and screen reader usable; no new dependency | new `src/components/search/*`, app and marketing layouts | 2 build, 3 wire | done |
| WA-21 | Sector treemap heat map | Server-side treemap with `d3-hierarchy`, coloured by rule state with labels. The owner's tiles are sized by market cap. Every other viewer's tiles are sized by the latest annual revenue from display-cleared SEC company facts, with the median size for a ticker without one and equal tiles when no revenue is stored. The caption says what sizes the tiles | new `src/heatmap/treemap.ts`, `src/db/sec-revenue.ts`, `src/app/[locale]/(app)/heatmap/page.tsx` | 2 build, 3 wire | done |
| WA-22 | Browser watchlist | Add and remove tickers in `localStorage`; star on company and stocks rows; watchlist filter on stocks; no server storage | new `src/components/watchlist/*`, company and stocks pages | 2 build, 3 wire | done |
| WA-23 | Data-dependent 404s return real statuses | Waitlist result pages with no store, missing ETF keys, invalid tabs and excess holdings pages answer with HTTP 404 in place of a 404 streamed inside HTTP 200; raw HTTP status asserted per case | `src/proxy.ts`, `src/app/[locale]/(app)/etf/fund/[key]/[tab]/page.tsx`, `src/app/[locale]/(marketing)/waitlist/*/page.tsx` | 4 | done |
| WA-24 | One aggregate request budget | Documents and router fetches share one aggregate budget per client: the page allowance plus 10% headroom (132 per minute by default). Router fetches, prefetches included, leave that headroom (12 by default), or the rest of the document allowance when smaller, for documents. A click whose router fetch gets a 429 therefore loads as a document, also after a mixed burst with earlier page loads. A link prefetches an address once per committed navigation; the bound and the click path are tested | `src/security/rate-limit.ts`, `src/components/kit/intent-link.tsx`, `src/proxy.test.ts`, `e2e/rate-budget.spec.ts` | 4 | done |

## Proposals not in this wave

- SEC-only public pages for insider filings and filings per ticker (not approved).
- Sector rank by rules met and a peers row, compare view for two tickers, state columns for 30 and 90 days ago.
- Czech locale, or dropping the Czech Republic from the footer line.
- A retry hint and shell on the 429 page.
