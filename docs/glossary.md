# Glossary, English to Slovak

One Slovak term per concept. Public text, alerts and the digest use these terms. `src/i18n/messages.test.ts` checks the state names, the retired terms and that no Slovak string is left in English. Native review is W23.

## Current verdict

| English | Slovak | Meaning |
| --- | --- | --- |
| verdict | vyhodnotenie | The current result for one ticker. |
| Buy | Kúpiť | Current signal meets Trend setup or Drawdown entry; Conditions met / Podmienky splnené appears while action wording is off. |
| Watch | Sledovať | No current entry path passes for a nonheld ticker. |
| Hold | Držať | A held ticker has no new entry path and no confirmed thesis break. |
| Sell | Predať | Only where the English shows it. |
| Thesis broken | Téza neplatí | A held ticker meets a fundamental rejection. |
| Insufficient data | Nedostatok údajov | Current score or signal evidence is absent, invalid or mismatched. |
| Trend setup | Vstup v trende | Company, entry, confirmed-field, score-share and trend checks. |
| Drawdown entry | Vstup po poklese | Drop, relative, fundamentals and stabilisation checks. |
| Core rule score | Skóre základných pravidiel | Earned points divided by evidenced points among nine weighted core rules. |
| Guide score /25 | Celkové skóre /25 | Full historical point score including catalyst. |

## Rule states

| English | Slovak | Note |
| --- | --- | --- |
| Conditions met | Podmienky splnené | Score-threshold Setup step. "Buy zone" / "Nákupná zóna" only with `ADVICE_OUTPUT` on. |
| Buy on drawdown | Nákup po poklese | Separate state for a qualifying drawdown-entry Buy; the rule score remains visible. |
| Watching | Sledované | |
| Waiting | Čaká sa | |
| Not now | Teraz nie | |
| Criteria broken | Kritériá porušené | Never "Porušené kritériá". |
| Not enough data | Nedostatok údajov | Gray, off the scale. |
| Pullback in uptrend | Pokles v rastúcom trende | |
| Buy | Kúpiť | One public stock action for the internal start and add tiers. |
| In portfolio | V portfóliu | The benchmark portfolio holds the stock; the badge does not change the signal. |

State names stay undeclined in quotes inside a sentence: v stave „Sledované“.

## Score and rules

| English | Slovak | Note |
| --- | --- | --- |
| score | skóre | |
| points | body | "z 25" for "of 25". |
| points with data, evidenced points | hodnotené body | In a sentence: "údaje pre {n} z 25 bodov", which fits every count. |
| rule | pravidlo | |
| core rules | základné pravidlá | |
| rejection rule, rejection check | vylučujúce pravidlo, vylučujúca kontrola | |
| Met / Not met | Splnené / Nesplnené | |
| No data | Bez údajov | A rule without data is left out, never 0. |
| coverage | dostupnosť údajov | "údaje pre X z 25 bodov" in a sentence. |
| flag | upozornenie | A flag used as a rule input states the fact: "Rotácia do rastových sektorov". |
| confirmations | potvrdenia | Context only. |
| threshold | prahová hodnota | |
| step (status scale) | stupeň | |
| band (rating range) | pásmo | |
| methodology | metodika | |
| unknown | neznáme | |

## Data and sources

| English | Slovak | Note |
| --- | --- | --- |
| data | údaje | Never "dáta" or "dátový". "dátum" (date) stays. |
| sample data | ukážkové údaje | |
| synthetic (prices, index) | fiktívne | |
| price data | cenové údaje | |
| macro data | makroekonomické údaje | "makro" as a short label. |
| stale data, delayed data | neaktuálne údaje, oneskorené údaje | |
| last updated | Aktualizované {date} | |
| data source | zdroj údajov | |
| vendor | poskytovateľ údajov | |
| benchmark | porovnávací index | SPY is the "porovnávací index SPY". |
| benchmark portfolio | referenčné portfólio | |
| screening universe | hodnotené akcie | |
| sample universe | ukážkové akcie | |
| screener, scanner | skener akcií | "Skener" in the navigation. ETF screener is "skener ETF". |
| earnings | hospodárske výsledky | "výsledky" as a short label. |
| earnings release | zverejnenie výsledkov | Same in judge evidence labels. |
| SEC filing | hlásenie pre SEC | |
| one reading (model) | zistené jedným modelom AI | "citát overený v hlásení" when the quote was found in the filing. |
| company narrative | investičný príbeh firmy | Separate from the investment thesis verdict. |
| two independent sources agree | zhodujú sa dva nezávislé zdroje | |
| discovered stock | nová akcia zo skenera | |
| ticker | ticker | The symbol only. |
| company | firma | |
| stock, share | akcia | The security. |
| close price | záverečná cena | "posledná záverečná cena" for the last close. |
| uptrend, downtrend | rastúci trend, klesajúci trend | |
| moving average | kĺzavý priemer | "MA50" and "MA200" as short labels. |
| traded value, dollar volume | denný obrat | "objem" is the number of shares. |
| heat map, sector map | heatmapa | |
| economic calendar | ekonomický kalendár | |
| economic release | zverejnenie ekonomických údajov | "termín zverejnenia" for its date. |
| total expense ratio | celkové náklady (TER) | "TER" as a short label. |
| fund holdings | zloženie fondu | "pozície" for individual holdings and counts. |
| listing (ETF) | kotácia fondu | One fund can have several. |
| benchmark proxy (ETF) | porovnávací index alebo ETF | |
| index members | zložky indexu | |
| Sharpe ratio | Sharpe ratio | |
| drawdown, max drawdown | pokles od maxima, maximálny pokles | |
| issuer | emitent | Of an ETF. |

## Track record and portfolio

| English | Slovak | Note |
| --- | --- | --- |
| track record | história výsledkov | |
| snapshot | stav k {date} | "záznam" as a noun. |
| time-weighted return | časovo vážený výnos | |
| since start | od začiatku | |
| owner's portfolio | portfólio prevádzkovateľa | |
| owner | prevádzkovateľ, vlastník | "prevádzkovateľ" is the site operator, "vlastník" the owner and admin role in the app. |
| trade ideas | obchodné nápady | |
| shortlist | užší výber | |
| add to a position | navýšenie pozície | |
| high-conviction add | navýšenie s vyššou váhou | |

## Account

| English | Slovak | Note |
| --- | --- | --- |
| plan | plán | A subscription plan. |
| watchlist | zoznam sledovaných | "Sledované" as a short label. |
| waitlist | čakací zoznam | "zápis" for signing up, "prihlásenie" only for signing in. |
| free plan | plán Zadarmo, bezplatný plán | |
| trial | skúšobné obdobie | "Na skúšku" as a short label. |
| email | e-mail | |

## Words that stay English

InvestBuddy, SPY, SEC, Form 4, FRED, VIX, MA50, MA200, EPS, TER, TWR, XBRL, SaaS, Fintech, ETF, ticker, insider.

## Wording gate

Public stock action labels (Buy / Kúpiť and the size tiers) show only with `ADVICE_OUTPUT` on. The methodology names the labels when it explains the rules. See `docs/wording-gate.md`.
