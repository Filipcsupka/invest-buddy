# ADR: core percentage and bonus findings

Date: 2026-10-11. Public scores are informational screening under ADR-001.

## Current verdict and independent scores

A current deterministic signal supplies Buy, Watch, Hold, Thesis broken or Insufficient data for the score session. Buy names Trend setup or Drawdown entry. Company Data appears first, followed by Technical score. Each headline divides confirmed earned points by its fixed ten-point maximum. Evidence coverage appears separately. Unknown and overdue inputs award no points and cannot improve the headline by shrinking its denominator.

## Decision

Data uses the Guide fundamentals weights: revenue acceleration 4, EPS beat or raised guidance 3, verified catalyst 2, and accumulation 1. Technical uses above both moving averages 3, uptrend 3, green-day volume 2, and dip in trend 2. Macro fit remains separate context out of five points. AI opinion awards no points.

Every Buy needs at least the existing Company Strong threshold of 6/10 and evidence for at least 8/10 Data points, applying the existing 80% coverage principle to the Data group. Current confirmed non-declining revenue, key-field confirmation and hard rejection checks still apply. Ordinary trend entry also needs at least the existing Entry Good threshold of 5/10 core Technical points and the entry filters. Filters alone cannot raise 2/10 core Technical points into an ordinary entry.

A confirmed quality drawdown may qualify with weak Technicals. It requires the same strong Data and coverage, a qualifying drawdown, sector-peer or SPY comparison, two fresh positive fundamentals, current revenue, confirmed key fields, stabilisation and no fundamental damage. These are owner-approved product rules derived from the Guide, without a validated return or edge claim. Strong Technicals cannot compensate for weak, incomplete or overdue Data.

With `CARRY_FORWARD=on`, field windows apply to current scoring and signal inputs. An old positive publication retains its evidence date even when scanned or copied today. Expired values become unknown for scoring. Last verified values, source dates and verification dates remain visible under Overdue or Po platnosti. Negative historical facts for holdings remain context beside the current assessment. A null scan does not erase the stored last verified finding.

| Rule id | Weight | Source | Refresh cadence | Class |
| --- | ---: | --- | --- | --- |
| `revenue-acceleration` | 4 | SEC or EODHD comparable revenue periods | Quarterly | Data |
| `earnings` | 3 | Collected EPS surprise or verified guidance evidence | Quarterly | Data |
| `catalyst` | 2 | Verified filing and release findings | Event driven | Data |
| `accumulation` | 1 | Price volume proxy or verified insider purchases | Daily | Data |
| `above-ma` | 3 | Daily price bars | Daily | Technical |
| `uptrend` | 3 | Daily price bars | Daily | Technical |
| `green-volume` | 2 | Daily price and volume bars | Daily | Technical |
| `dip` | 2 | Daily price bars | Daily | Technical |
| `rotation` | 2 | Daily prices across the screening universe | Daily | Macro context |
| `macro-data` | 3 | FRED, Treasury and VIX observations | Daily to monthly | Macro context |

The accumulation rule can be met from daily volume or Form 4 data. Occasional 13F holdings are separate research context and are not a scored rule. Verified AI research supplies facts from filings and releases for human-readable evidence. AI output itself awards no points.

## Compatibility

The engine retains its ten rule weights, legacy 25-point total, stored audits, state strings and immutable history. `score()` output stays backward compatible. New signals carry version `2026-12-04.1`. Current entry eligibility uses the two groups; the legacy combined total does not veto an otherwise eligible entry. Stored ideas and historical signals remain dated events. No migration or historical rewrite is part of this model.
