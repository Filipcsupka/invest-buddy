# Public wording gate

`ADVICE_OUTPUT` defaults to `off`. Turning it on requires the lawyer's review of action labels, position tiers, plans and the sizing guide. Rule states remain visible while it is off. They describe published screening rules and do not name a trade.

## Current verdict wording

The current decision is Buy, Watch, Hold, Thesis broken or Insufficient data. Buy names Trend setup or Drawdown entry when `ADVICE_OUTPUT` is on. With the flag off, Conditions met / Podmienky splnené replaces the Buy action word while the path and checks remain visible. Thesis broken applies only to benchmark holdings. Every action surface carries the informational screening disclaimer. Stored ideas are labelled as dated events beneath the current verdict. Ranked scanner and dashboard views remain a legal wording review item before the flag is enabled.

## Action wording held by `ADVICE_OUTPUT`

| Surface | English strings | Slovak strings | When off |
| --- | --- | --- | --- |
| Company and idea cards, `ideas.actions` | “Buy”, “Reduce” | “Kúpiť”, “Znížiť” | The card shows the ticker, rule state on the company page, and evidence sources. |
| Card size tiers, `ideas.tiers` and `ideas.tiersShort` | “About 1/3 of a full position”, “About 1/2 of a full position”, “1/3”, “1/2” | “Asi 1/3 plnej pozície”, “Asi 1/2 plnej pozície”, “1/3”, “1/2” | All tiers are absent. |
| Card plan, `ideas.trigger` and stored plan text | “Add or upgrade trigger”, plus stored trigger, invalidation and opportunity cost | Translated plan text, with English fallback | The plan, verdict, ratings and model text are absent. |
| Ideas list | The same card strings | The same card strings | `/ideas` returns 404, including when `IDEAS_PAGE` is on or fixture data is selected. |
| Sizing metadata and page, `meta.sizingDescription` and `sizing.*` | “add rules”, “Add rows”, “Add one third of full”, “Add one half of full”, “Before an add”, “At most one add per month”, “a Buy signal is shown for a stock already held”, “Never add past the cap”, “REDUCE signal” | “pravidlami navyšovania”, “Riadky s navýšením”, “Navýšenie o tretinu plnej pozície”, “Navýšenie o polovicu plnej pozície”, “Pred navýšením pozície”, “Najviac jedno navýšenie za mesiac”, “pri akcii, ktorú už držíte, zobrazuje signál „Kúpiť“”, “Nikdy nenavyšujte pozíciu nad limit”, “Signál „Znížiť“” | `/sizing` returns 404. Navigation and sitemap omit it. |
| Track record tiers, `trackRecord.signalTiers` | “Buy · 1/3”, “Buy · 1/2” | “Kúpiť · 1/3”, “Kúpiť · 1/2” | Score rows show the rule state. Judge rows say “Recorded rule event” or “Zaznamenaná udalosť podľa pravidiel”. |

Public cards never show the stored EUR amount, even when `ADVICE_OUTPUT` is on. The amount belongs to the owner's private workflow under ADR-001.

## Wording that stays visible with the flag off

- Home: “Nine core rules make the public percentage” describes the method. “no position sizes, price targets or personal trade instructions” and “Nenájdete tu veľkosti pozícií, cieľové ceny ani osobné pokyny k obchodom” state the product limit.
- Disclaimer: `common.disclaimer` reads “Informational screening only. Same rules for every visitor. No personal investment advice.” and in Slovak “Iba informačný prehľad podľa pravidiel. Rovnaké pravidlá pre každého návštevníka. Nejde o osobné investičné poradenstvo.” Share images use the shorter `common.ogDisclaimer`: “Informational screening only. No personal investment advice.” The pricing page repeats the same ADR-001 line and says that both tiers show the same rules and scores.
- Track record window: forward returns and the beat rate use 20 trading days (`trackRecord.hitRate`, `trackRecord.periodNote`).
- Track record: “measured buy signals”, “buy signals, too few to conclude”, “Podiel nákupných signálov” and “Počet nákupných signálov” describe historical counts, not an action for the reader. “Start at zero”, “since start” and “SPY since start” refer to chart time.
- Company and dashboard: “Nákupy insiderov alebo inštitúcií” describes source data. “bez signálu na ďalší nákup” states that no purchase signal exists. “Znížený výhľad” and related rejection text describe guidance changes.
- Owner allocation: `ownerAllocation.*` contains add, buy and reduce terms in both locales. It remains behind `OWNER_VIEW`; it is not a public route while that flag is off.
- The daily digest and Telegram post use localized rule states only. Future email templates must follow the same rule while `ADVICE_OUTPUT` is off.
- A qualifying drawdown-entry Buy shows “Buy on drawdown” / “Nákup po poklese” as its state. Its percentage remains the rule score; “Conditions met” / “Podmienky splnené” names the score-threshold Setup state.

Before enabling the flag, check the English and Slovak company card, ideas list, sizing page, track record and alert templates with the lawyer. Rule state labels are still visible with the flag off; a legal objection to those labels requires a separate product decision.

## Exact EN/SK string inventory

Each row quotes one current dictionary string containing buy, add, start, reduce or a Slovak equivalent. “Hidden” means `ADVICE_OUTPUT` must be on. “Owner” means the private `OWNER_VIEW` route holds the text. “Visible” describes facts, history, a disclaimer or time. Stored judge text is not a fixed dictionary string; the card hides it when the flag is off.

| Key | Off state | Exact string |
| --- | --- | --- |
| `en.meta.sizingDescription` | Hidden | Illustrative position percentages by account and cash range, with per-name limits and add rules. |
| `en.home.buildBody` | Visible | Nine core rules make the public percentage. Each checks collected data you can inspect on the company page. Ad hoc catalyst evidence is shown separately. A rejection rule overrides the percentage. |
| `en.home.leavesOutBody` | Visible | Every visitor sees the same result. There are no position sizes, price targets or personal trade instructions. A score says which published conditions a stock meets today, and it knows nothing about your money or your goals. |
| `en.trackRecord.hitRate` | Visible | 20-trading-day SPY beat rate: {rate} across {n} measured buy signals. |
| `en.trackRecord.smallSample` | Visible | {n} buy signals, too few to conclude. |
| `en.trackRecord.signalTiers.STARTER` | Hidden | Starter |
| `en.trackRecord.signalTiers.ADD_THIRD` | Hidden | Buy · 1/3 |
| `en.trackRecord.signalTiers.ADD_HALF` | Hidden | Buy · 1/2 |
| `en.portfolio.liveChartNote` | Visible | Both lines start at zero on the first date. The portfolio line chains daily returns net of deposits (time-weighted return). SPY uses the last close on or before each date. |
| `en.portfolio.twrSince` | Visible | Time-weighted return since start |
| `en.portfolio.kpiCurrent` | Visible | Return since start |
| `en.portfolio.chartAria` | Visible | Portfolio and SPY, change in percent since the first date, zero is the starting value |
| `en.portfolio.benchmarkSince` | Visible | SPY since start |
| `en.methodology.scoreBody` | Visible | Nine core rules use data collected at least quarterly. The percentage divides points met by points with data among those rules. A core rule without data is omitted and the page shows how many core rules have data. Ad hoc catalyst findings appear separately as a bonus and never change the percentage or displayed band. |
| `en.errors.notFoundBody` | Visible | The address may be mistyped, or the ticker is not in the sample universe. |
| `en.errors.notFoundBodyLive` | Visible | The address may be mistyped, or the ticker is not in the screening universe. |
| `en.ideas.tiers.STARTER` | Hidden | Starter, about 1/3 of a full position |
| `en.ideas.tiers.ADD_THIRD` | Hidden | About 1/3 of a full position |
| `en.ideas.tiers.ADD_HALF` | Hidden | About 1/2 of a full position |
| `en.ideas.tiersShort.STARTER` | Hidden | Starter |
| `en.ideas.tiersShort.ADD_THIRD` | Hidden | 1/3 |
| `en.ideas.tiersShort.ADD_HALF` | Hidden | 1/2 |
| `en.ideas.actions.START_POSITION` | Hidden | Buy |
| `en.ideas.actions.ADD` | Hidden | Buy |
| `en.ideas.actions.HIGH_CONVICTION_ADD` | Hidden | Buy |
| `en.ideas.actions.REDUCE` | Hidden | Reduce |
| `en.ideas.trigger` | Hidden | Add or upgrade trigger |
| `en.sizing.matrixNote` | Hidden | The table uses 10% to 30% cash. Percentages refer to the total portfolio, not the cash balance. Add rows show an increase to an existing position. |
| `en.sizing.starter` | Hidden | Starter |
| `en.sizing.addThird` | Hidden | Add one third of full |
| `en.sizing.addHalf` | Hidden | Add one half of full |
| `en.sizing.addTitle` | Hidden | Before an add |
| `en.sizing.addRule` | Hidden | At most one add per month, and only when a Buy signal is shown for a stock already held. Leave room below the cap; if price drift has already put the name at or above it, wait. Never add past the cap. |
| `en.sizing.reduceRule` | Hidden | A REDUCE signal points back toward the standard size or the cap. It does not set a transaction amount. |
| `en.sizing.example` | Hidden | For an illustrative EUR 20,000 portfolio with 20% cash, a STARTER tier is 2% of the total portfolio, or EUR 400. The per-name cap is 8%, or EUR 1,600. An ADD_THIRD tier is another 2 percentage points before checking the current holding against that cap. |
| `en.ownerAllocation.reserve` | Owner | Held for adds |
| `en.ownerAllocation.monthlyMissing` | Owner | The monthly contribution is missing, so the add reserve and cash-drag note cannot be calculated. |
| `en.ownerAllocation.historyNote` | Owner | The Flex baseline does not record executed add dates. Adds wait until this month's trade history is confirmed. |
| `en.ownerAllocation.tiers.STARTER` | Owner | Starter |
| `en.ownerAllocation.tiers.ADD_THIRD` | Owner | Add |
| `en.ownerAllocation.tiers.ADD_HALF` | Owner | High-conviction add |
| `en.ownerAllocation.reasons.TIER_AMOUNT` | Owner | Tier share of starting free cash. |
| `en.ownerAllocation.reasons.ORDER_CEILING` | Owner | The order ceiling reduced the tier amount. |
| `en.ownerAllocation.reasons.CASH_LIMIT` | Owner | Remaining cash limited this add. |
| `en.ownerAllocation.reasons.ADD_ALREADY_THIS_MONTH` | Owner | An add is already recorded for this ticker this month. |
| `en.ownerAllocation.reasons.ADD_HISTORY_UNKNOWN` | Owner | Executed add history is unavailable; confirm it before assigning money. |
| `sk.meta.sizingDescription` | Hidden | Ilustračné percentá pozície podľa veľkosti účtu a hotovosti, s limitom na jednu firmu a pravidlami navyšovania. |
| `sk.rules.accumulation` | Visible | Nákupy insiderov alebo inštitúcií |
| `sk.ruleDefinitions.accumulation` | Visible | Údaje ukazujú nákupy insiderov alebo inštitúcií. |
| `sk.reasons.earningsMiss` | Visible | EPS pod odhadom a znížený výhľad |
| `sk.home.leavesOutBody` | Visible | Každý návštevník vidí rovnaký výsledok. Nenájdete tu veľkosti pozícií, cieľové ceny ani osobné pokyny k obchodom. Skóre hovorí, ktoré zverejnené podmienky akcia dnes spĺňa. Vaše financie ani investičné ciele skóre nezohľadňuje. |
| `sk.company.inputs.guidanceCut` | Visible | Znížený výhľad |
| `sk.company.inputs.earningsMissAndGuidanceCut` | Visible | EPS pod odhadom a znížený výhľad |
| `sk.company.inputs.insiderOrInstitutionalAccumulation` | Visible | Nákupy insiderov alebo inštitúcií |
| `sk.trackRecord.hitRate` | Visible | Podiel nákupných signálov, ktoré za 20 obchodných dní prekonali SPY: {rate} z {n} vyhodnotených. |
| `sk.trackRecord.smallSample` | Visible | Počet nákupných signálov: {n}. Na spoľahlivý záver je to príliš málo. |
| `sk.trackRecord.signalTiers.ADD_THIRD` | Hidden | Kúpiť · 1/3 |
| `sk.trackRecord.signalTiers.ADD_HALF` | Hidden | Kúpiť · 1/2 |
| `sk.portfolio.heldNoSignal` | Visible | V portfóliu, bez signálu na ďalší nákup |
| `sk.methodology.scoreBody` | Visible | Deväť základných pravidiel používa údaje, ktoré sa obnovujú aspoň raz za štvrťrok. Percento je podiel získaných bodov na hodnotených bodoch týchto pravidiel. Základné pravidlo bez údajov sa vynechá a stránka uvádza, pre koľko základných pravidiel máme údaje. Jednorazové zistenia o katalyzátoroch sa zobrazujú samostatne ako bonus a nikdy nemenia percento ani zobrazený stupeň. |
| `sk.methodology.rejectionBody` | Visible | Klesajúce tržby, EPS pod odhadom spolu so zníženým výhľadom a firma bez tržieb alebo s podozrením na umelé nafúknutie ceny akcie majú prednosť pred súčtom bodov. Záverečná cena pod MA200 alebo MA50 pod MA200 akciu vylúči len vtedy, keď sa zároveň zhoršia fundamenty, vrátane zmeny investičného príbehu firmy. |
| `sk.ideas.tiers.ADD_THIRD` | Hidden | Asi 1/3 plnej pozície |
| `sk.ideas.tiers.ADD_HALF` | Hidden | Asi 1/2 plnej pozície |
| `sk.ideas.tiersShort.ADD_THIRD` | Hidden | 1/3 |
| `sk.ideas.tiersShort.ADD_HALF` | Hidden | 1/2 |
| `sk.ideas.actions.START_POSITION` | Hidden | Kúpiť |
| `sk.ideas.actions.ADD` | Hidden | Kúpiť |
| `sk.ideas.actions.HIGH_CONVICTION_ADD` | Hidden | Kúpiť |
| `sk.ideas.actions.REDUCE` | Hidden | Znížiť |
| `sk.ideas.downgraded` | Hidden | Znížené zo signálu „{action}“ |
| `sk.sizing.matrixNote` | Hidden | Tabuľka počíta s 10 až 30 % hotovosti. Percentá sa vzťahujú na celé portfólio, nie na zostatok hotovosti. Riadky s navýšením sa vzťahujú na existujúcu pozíciu. |
| `sk.sizing.addThird` | Hidden | Navýšenie o tretinu plnej pozície |
| `sk.sizing.addHalf` | Hidden | Navýšenie o polovicu plnej pozície |
| `sk.sizing.addTitle` | Hidden | Pred navýšením pozície |
| `sk.sizing.addRule` | Hidden | Najviac jedno navýšenie za mesiac, a to len vtedy, keď sa pri akcii, ktorú už držíte, zobrazuje signál „Kúpiť“. Nechajte si rezervu pod limitom. Ak pozícia vplyvom rastu ceny limit už dosiahla alebo prekročila, počkajte. Nikdy nenavyšujte pozíciu nad limit. |
| `sk.sizing.reduceRule` | Hidden | Signál „Znížiť“ naznačuje návrat k štandardnej veľkosti alebo k limitu. Neurčuje sumu transakcie. |
| `sk.sizing.example` | Hidden | Pri ilustračnom portfóliu 20 000 EUR s 20 % hotovosti tvorí úvodná pozícia 2 % celého portfólia, teda 400 EUR. Limit na jednu firmu je 8 %, teda 1 600 EUR. Navýšenie o tretinu plnej pozície znamená ďalšie 2 percentuálne body. Existujúcu pozíciu treba ešte porovnať s týmto limitom. |
| `sk.ownerAllocation.reserve` | Owner | Rezerva na navýšenia |
| `sk.ownerAllocation.monthlyMissing` | Owner | Mesačný vklad chýba, preto sa nedá vypočítať rezerva na navýšenia ani posúdiť nevyužitá hotovosť. |
| `sk.ownerAllocation.cashDrag` | Owner | Voľná hotovosť presahuje tri mesačné vklady. Skontrolujte nevyužitú hotovosť, nákup však nie je nutný. |
| `sk.ownerAllocation.historyNote` | Owner | Navýšenie sa odkladá, ak dostupná história obchodov Flex nepotvrdzuje obchody z tohto mesiaca. |
| `sk.ownerAllocation.tiers.ADD_THIRD` | Owner | Navýšenie |
| `sk.ownerAllocation.tiers.ADD_HALF` | Owner | Navýšenie s vyššou váhou |
| `sk.ownerAllocation.reasons.ORDER_CEILING` | Owner | Sumu znížil horný limit pokynu. |
| `sk.ownerAllocation.reasons.CASH_LIMIT` | Owner | Navýšenie obmedzila zostávajúca hotovosť. |
| `sk.ownerAllocation.reasons.RESERVE_LIMIT` | Owner | Nové pozície obmedzuje rezerva na navýšenia. |
| `sk.ownerAllocation.reasons.ADD_ALREADY_THIS_MONTH` | Owner | Pri tejto akcii už tento mesiac evidujeme navýšenie pozície. |
| `sk.ownerAllocation.reasons.ADD_HISTORY_UNKNOWN` | Owner | História vykonaných navýšení nie je k dispozícii. Pred pridelením sumy ju potvrďte. |
| `en.ownerAllocation.reasons.MAX_POSITIONS` | Owner | The open position limit is reached, so a new name waits. |
| `en.ownerAllocation.overLimitNote` | Owner | Shown for review only. The allocation never sells to bring a holding back under a limit. |
| `sk.ownerAllocation.reasons.MAX_POSITIONS` | Owner | Počet otvorených pozícií dosiahol limit, nová firma preto čaká. |
| `sk.ownerAllocation.overLimitNote` | Owner | Len na kontrolu. Rozdelenie hotovosti nikdy nepočíta s predajom, ktorý by pozíciu vrátil pod limit. |

## Shortlist (`shortlist.*`)

The shortlist on the scanner (docs/shortlist.md) is visible to the owner and to Plus and trial customers; everyone else gets a lock card. Its strings describe checks, order and sector counts. None contains buy, add, start, reduce, sell or a Slovak equivalent, and none shows an amount. `shortlist.tradedValue` ("Traded value {n} USD a day") is market liquidity, not a position size. `shortlist.lede` says the rule state of each name stays the same and that a check without data does not remove a name. The ranked order is still a lawyer question (legal-pack.md).

## Dashboard (`dashboard-messages.*`)

The dashboard shows the owner's portfolio against SPY with the `portfolio.*` strings, then the stock state changes and highest scores, then the ETF rating band changes and highest ratings. The asset class cards show each class's share of the portfolio, the number of positions and “Return against cost (past, not a forecast)” / “Výnos oproti nákupnej cene (doterajší, nie prognóza)”. They give no amount. With no ETF held, the ETF card says “No ETF held” / “Žiadne ETF v portfóliu”. Stock states use the rule state labels: score-threshold Setup reads “Conditions met” and qualifying drawdown-entry Buy reads “Buy on drawdown” while `ADVICE_OUTPUT` is off. ETF bands use the `etf-messages` band names. The tile notes say that a score or rating is the share of rule points met and not a forecast.

The ranked order is still an open lawyer question in `legal-pack.md`. The dashboard places ranked stocks and ETFs near the portfolio's past returns. Review that combined presentation before public release.

## Status label (ST1)

`status.advice.setup` ("Buy zone", "Nákupná zóna") and `status.headlineAdvice.setup` are used only when `ADVICE_OUTPUT` is on. The score-threshold Setup state reads "Conditions met" / "Podmienky splnené". A qualifying drawdown-entry Buy reads "Buy on drawdown" / "Nákup po poklese".
