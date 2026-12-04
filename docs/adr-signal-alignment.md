# ADR-006: signal alignment (C5 decisions)

Date: 2026-10-14. Status: partly decided. Public output stays informational screening under ADR-001.

The C5 review compared `src/engine/signals.ts` with `InvestingGuide.md` and listed six decisions, called D1 to D6 here. They are not the lane DATA tasks of the same name. This record lists each one with what the docs and the vault already say. A decision with no owner answer on file is open. Nothing below is a new decision.

## Public verdict projection

The public ticker verdict follows the current deterministic signal for the same score session. Invalid or absent current evidence yields Insufficient data. A held THESIS_BROKEN signal yields Thesis broken. START_POSITION, ADD and HIGH_CONVICTION_ADD yield Buy with Trend setup or Drawdown entry. A held HOLD yields Hold; remaining non-Buy actions yield Watch. Stored ideas are dated events and do not determine the current verdict. Rejection reasons precede entry checks. The benchmark holding is context only. Signal version `2026-12-04.1` applies the independent Data and Technical eligibility in `docs/adr-score-display.md`; the score version and historical 25-point audits remain unchanged.

## Decisions

| # | Question | Options | State | Source |
| --- | --- | --- | --- | --- |
| D1 | Data needed for START | Independent Data and Technical groups | Owner approved: Data at least 6/10 with 8/10 coverage; ordinary entry also needs 5/10 core Technical points and entry checks | `docs/adr-score-display.md` |
| D2 | Data needed for ADD | Ordinary entry or confirmed quality drawdown | Owner approved: the same Data guard; confirmed quality drawdown may qualify with weak Technicals, without a legacy combined floor | `docs/adr-score-display.md` |
| D3 | Count `data_rule` and `verified_single` in signals | count both, or drop both from the score | Done in code (EN4, #177); owner sign-off not on file | `docs/roadmap/board.md`; `docs/data.md` single-extractor rule |
| D4 | Retire the private point tables | derive ratings from the Guide score, or keep both | Done in code (EN5, #177); owner sign-off not on file | `docs/roadmap/board.md` |
| D5 | Sizing: Guide EUR bands or the draft `allocation-config.ts`, and EUR bands against percent of cash | Guide bands (initial 20 to 40, add 20 to 50, from EUR 200 a month) or draft values | Open | `docs/roadmap/lane-engine.md` EN10 |
| D6 | Drawdown entry and breakout retest | drawdown entry with quality and sector checks; retest remains open | A qualifying drawdown produces public Buy at the ADD tier, regardless of holdings. Trend alone does not veto it. | `docs/roadmap/lane-engine.md` EN7, EN8 |

## Decided by the owner

- 2026-10-14, EN47: the Setup threshold stays at 72% of the 23 core points. The 78.3% proposal is not adopted.
- PM3 is superseded for the drawdown-entry rule. No DEEP_ADD action or take-profit rule is present. A qualifying stock drawdown produces Buy; held names carry only an In portfolio badge.

## Still open

- Public stock actions use Buy for START_POSITION, ADD and HIGH_CONVICTION_ADD. Amounts remain outside public output.
- Owner sign-off on D3 and D4. The code follows the defaults above, so a "no" means a rule change and a golden refresh.
- D5, the sizing values, plus the IBKR fee and minimum order (draft EUR 0.35, unverified).
- D6 breakout retest: whether it triggers a separate action, and its lookback and tolerance values.
- `EPS_BEAT_MIN_SURPRISE_PCT`: keep 0 or use 2 (C5c).
- Pre-revenue profile (EN43): not decided.
- Wording of the 7 October START for AMD in the track record, from the 18-point rule: not decided.

## Effect on code

Any change to D1 to D4 bumps `SIGNAL_RULES.version` or `SCORE_RULES_VERSION` and refreshes the golden fixtures in `src/engine/fixtures` in the same PR.
