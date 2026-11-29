# #1254 Decide the shared goal-level model for app Level menus

- Issue: [#1254](https://github.com/sirloinbh/project-standards/issues/1254) (parent [#1253](https://github.com/sirloinbh/project-standards/issues/1253))
- Branch: `docs/1254-goal-levels-adr`
- Next: #1255 (calculation package), #1256 (UI components), #1257 (Level menu in each app)

## Changes — 2026-11-29

[ADR-0032](../adr/0032-goal-levels.md) records the model every app's Level menu follows:

- Timeline: Lv0 measurement from 2026-11-29 to 2027-01-01, then Lv1 to Lv11 as calendar years ending 2038-01-01. Each level is four 12-week plans, each followed by a review week.
- Metrics are `curve`, `hold`, or `milestone`. The curves are log `ln(1+n)/ln(12)`, linear `n/11`, exponential `(1.6^n-1)/(1.6^11-1)`, geometric, and explicit tables, with rounding to a unit and exact Lv0 and Lv11 values.
- The achievement rate is `(actual - baseline) / (target - baseline)`, and the status is over, met, partial, or missed (thresholds 110 %, 100 %, 80 %). The level rate is the lowest metric rate. Status is computed, not stored.
- Plans are versioned. Re-planning from an actual value keeps the final goal and the curve shape, and only runs when the owner chooses it.
- Review round 1 added the edge cases: a re-plan rule for `geometric` and `table` metrics, a rate when a rounded target equals the baseline (no division by zero), cumulative `milestone` rates, and skipping metrics with no target at a level.
- Sub-goals hang under a level or a 12-week plan. Links between levels can cross apps.
- Each app implements six tables: `goal_metrics`, `level_plans`, `level_results`, `plan_revisions`, `sub_goals`, and `goal_links`. The tracking issue named five; `goal_metrics` was added so a goal's metric definitions have their own table.
- Goal values are personal: they stay in each app's database and never go into this public repo, issues, or PRs.

`docs/design.md` section 2 lists the decision. There is no separate ADR index file; that table is where decisions are listed.

## Verification

- `npm run check:docs`: passes (registry, docs, workflows, secret scan, relative links and anchors).
