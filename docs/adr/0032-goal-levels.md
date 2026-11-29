# 0032. Goal levels: one long-term goal per app, Lv0 to Lv11, one level per year

- Status: Accepted (issue #1254, parent #1253; user decisions 2026-11-29)
- Date: 2026-11-29
- Builds on: [ADR-0025](0025-ids-numbers-checked-int8-parser.md) (ids and numbers on the wire), [ADR-0031](0031-design-system-repository.md) (shared UI comes from the design-system release).
- Implemented by: #1255 (calculation package), #1256 (UI components), #1268 (the Level menu as one central module, [docs/level-menu.md](../level-menu.md)), #1257 (adopting it in each app).
- Amended: 2026-11-29 (#1268, user decision): the API and the page are one centrally managed module instead of eight app implementations; a seventh table, `goal_settings`, holds the dates and the day the plan was fixed.

## Context

Each of the 8 apps records daily activity, but none shows progress toward a long-term goal. On 2026-11-29 the owner asked for a level system in every app:

- The current state is the first level and the expert state is the last.
- Targets between them grow step by step (progressive overload), along a curve chosen per app: log, linear, or exponential.
- Every level has a deadline.
- Each level records whether the target was exceeded, met, or missed. The plan can be changed. Each level can be split into smaller goals.
- Goals that depend on each other across apps are shown together.

The first proposal, levels for daily to-do lists plus experience points, was replaced by quantitative targets in the same conversation. Without one written model, 8 apps would compute targets, deadlines, and achievement in 8 slightly different ways.

## Decision

### 1. Timeline

| Level | Period | Role |
|---|---|---|
| Lv0 | 2026-11-29 to 2027-01-01 | Measure and test: 4 weeks of measurement, then the plan is fixed. Lv0 values are the baseline |
| Lv1 to Lv11 | One calendar year each, from Jan 1 to the next Jan 1 (Lv1 is 2027, Lv11 is 2037) | Lv*n* must be reached by its end date. Lv11 is the final goal, due 2038-01-01 |

- A level is a calendar year, not 52 x 7 days. A 364-day level would drift one or two days a year away from Jan 1.
- **Year structure:** a level is split into four 12-week plans, each followed by a review week (weeks 13, 26, 39, and 52), the same cycle as plan-routine's 12-week feedback. Week 1 starts on Jan 1. The one or two days left after week 52 belong to the last review week.
- The dates are stored with each goal, not hard-coded. The values above are the defaults the Lv0 setup screen fills in.

### 2. Goals and metrics

Each app has one **goal**: a name and a set of **metrics**. A metric is one of three kinds.

| Kind | What it is | Example |
|---|---|---|
| `curve` | A number that moves from a baseline to a final value along a curve | Four-lift 1RM total, body fat %, net worth |
| `hold` | A number to keep inside a band | Body weight kept within ± 1 kg of a set value |
| `milestone` | A list of named items assigned to levels; the target is "all items up to this level are done" | Subjects to finish, certifications, career stages |

A `curve` metric has:

- a **direction**: `up` if the number should grow, `down` if it should shrink, such as pace or body fat;
- a **baseline** (the Lv0 value) and a **final value** (the Lv11 value);
- a **curve**;
- a **rounding unit**.

### 3. Curves

Progress *p(n)* is 0 at Lv0 and 1 at Lv11.

| Curve | *p(n)* | Shape |
|---|---|---|
| `log` | `ln(1+n) / ln(12)` | Big steps early and small steps late, like beginner gains |
| `linear` | `n / 11` | The same step every year |
| `exponential` | `(1.6^n − 1) / (1.6^11 − 1)` | Small steps early and big steps late, like compounding. For metrics that start at 0 |
| `geometric` | target = `baseline × (final / baseline)^(n/11)` | The same percentage step every year. Baseline and final must be above 0 (salary, savings rate) |
| `table` | An explicit value per level | Front-loaded or stepped plans |

- **Target formula:** for `log`, `linear`, and `exponential`, target(*n*) = baseline + (final − baseline) × *p(n)*. The same formula works for `down` metrics, because final − baseline is negative.
- **Rounding:** each target is rounded to the metric's unit (for example 5 kg, 5 km, 10 s, 1 %, or 10,000 KRW). Lv0 is always the exact baseline and Lv11 the exact final value. Rounding may give two levels the same target; that is allowed.
- **Rounding direction:** rounding goes to the nearest unit. If a goal is a threshold that rounding must not cross, choose a final value on the safe side of it; for example, a sub-3:30 marathon needs a pace under 4:59 per km, so with a 10-second unit the final pace is 4:50, not 5:00.

### 4. Achievement rate and status

- **Rate:** for a `curve` metric at level *n*, the rate is `(actual − baseline) / (target(n) − baseline)`. This is correct for `down` metrics too.
- **Level 0:** at Lv0 the target equals the baseline, so the rate is defined as 100 % once a value is recorded.
- **Target equal to the baseline at a later level:** this can happen after rounding. The rate is then 100 % when the actual value is at or past the target in the metric's direction, and 0 % otherwise. The formula never divides by zero.
- **Other kinds:** a `hold` metric is 100 % inside the band and 0 % outside it. A `milestone` metric's rate at level *n* is the share of done items among all items assigned to Lv1 through Lv*n*. It counts cumulatively, so an item left over from an earlier level still counts against the current one.

The status comes from the rate:

| Rate | Status |
|---|---|
| 110 % or more | over |
| 100 % to under 110 % | met |
| 80 % to under 100 % | partial |
| under 80 % | missed |

- **Level rate:** a level's rate is the **lowest** rate among its metrics, because a level is reached only when every metric reaches its target. A metric with no target at that level, such as a `milestone` with no items up to it, is skipped.
- **Status is computed, not stored.** The stored record is the actual value and its date. Status is recalculated from the current plan, so a revision never leaves a stale status behind.
- **When a level counts as reached:** a level is reached when its rate is at least 100 % on or before its end date. Reaching it late records the date and marks it "late". The result is kept either way, including over and under results.

### 5. Plan revisions and re-planning

- **Every change is a revision.** A revision records:
  - the metric and the level it changes;
  - the old and the new value: a target, the final value, the curve, the unit, or the dates;
  - the reason and the date.
- **Plan versions:** the first plan is version 1, and each revision adds a version. Old versions are never deleted, so the screen can compare the original plan with the current one.
- **Re-plan:** an action the owner chooses. It is never automatic. It takes the latest actual value at level *k* (Lv0 to Lv10; at Lv11 nothing is left to re-plan) and recomputes levels *k*+1 to 11 on the same curve shape:
  - for `log`, `linear`, and `exponential`: normalized progress *p'(n)* = (*p(n)* − *p(k)*) / (1 − *p(k)*), and new target(*n*) = actual + (final − actual) × *p'(n)*;
  - for `geometric`: new target(*n*) = actual × (final / actual)^((*n* − *k*) / (11 − *k*)). The actual value must be above 0;
  - for `table`: there is no curve to follow, so the owner edits the remaining values by hand, and each edit is a revision.

  Over-achievement lowers the remaining steps, and under-achievement raises them, so the final goal stays where it was. A re-plan is saved as one revision.

### 6. Sub-goals

A level breaks down into the four 12-week plans, and each plan breaks down into weekly goals. A sub-goal has:

- a title;
- a parent: a level, or a 12-week plan;
- a start date and a deadline;
- optionally a link to a metric, with a target and an actual value. Without a metric, it is a done/not-done item.

Sub-goals have their own status by the same thresholds. They do not change the level rate, which comes only from the metrics.

### 7. Goal links

A level can link to a level of the same app or of another app.

- **Kinds:** `prerequisite` (this level needs that one) or `related`.
- **Storage:** a link is stored in the app that owns it, as the target app's project name and level number.
- **Display:** the level card shows the link with a URL to the other app's Level menu (`https://<app domain>/level#lv<n>`).
- **Later:** reading the linked level's live status goes through the shared-ai tool hub. It is a follow-up, not part of the first version.

### 8. Data model each app implements

Ids and numbers follow ADR-0025. Values are stored as `numeric` so that decimals (km, minutes per km) and large integers (KRW) both fit.

| Table | Rows |
|---|---|
| `goal_metrics` | The goal's metrics: key, label, kind, direction, unit, rounding unit, baseline, final value, curve, and the band for `hold` |
| `level_plans` | One row per plan version, level, and metric: start date, end date, target (and the `milestone` items of that level) |
| `level_results` | Recorded actual values: metric, level, value, date |
| `plan_revisions` | Version, metric, level, field, old value, new value, reason, date |
| `sub_goals` | Parent level or 12-week plan, title, start date, deadline, optional metric, target, and actual value |
| `goal_links` | Level, target project, target level, kind |
| `goal_settings` | One row: the Lv0 and Lv1 start dates and the day the plan was fixed (added in #1268) |

The formulas live in one shared package (#1255), so each app stores inputs and results, not its own math. The tables, the API and the page are one centrally managed module (#1268): the SQL is `backend/src/standard/level-tables.sql`, which each app copies into its own numbered migration, because the migration runner keeps one order per app.

### 9. The Level menu

- **Where:** every app adds a menu item that opens `/level`.
- **What it shows:**
  - the ladder from Lv0 to Lv11, with dates, targets, actual values, and status;
  - the current level card, with days left and linked goals;
  - result entry;
  - revision history, with the re-plan action;
  - sub-goals.
- **Lv0 setup screen:** the owner enters each metric's baseline, final value, curve, and unit. The screen shows the computed ladder before the plan is fixed.
- **Components:** the UI pieces come from the design system (#1256, ADR-0031).

### 10. Privacy

The goal values are personal data, for example salary, net worth, body composition, and career plans.

- They are entered in each app and stored only in that app's database.
- They are not written into any repository, issue, PR, commit, or log. This repository is public.
- Tests and fixtures use made-up numbers.

## Options considered

| Option | Result |
|---|---|
| Levels for the daily to-do list, with experience points for days where everything is done | Replaced by the owner with quantitative long-term targets. A daily streak may come back later as motivation, separate from levels |
| Equal intervals from 2026-11-29 to 2037-09-12 (the first deadline) | Replaced by the owner with a measurement phase and calendar-year levels to 2038-01-01 |
| 52-week (364-day) levels | Rejected: they drift off Jan 1 every year |
| Status stored with each result | Rejected: it goes stale after a revision. It is computed instead |
| Automatic re-plan after every result | Rejected: the owner chooses when to re-plan, so a bad week does not silently rewrite the plan |
| Each app computes targets itself | Rejected: the formulas would drift apart across 8 apps. One shared package instead |
| Each app writes its own API and page (the first version of this ADR) | Replaced on 2026-11-29 (#1268): the code is almost the same in all 8 apps, so it would be written and reviewed 8 times and drift apart. One central module instead |
| Goal values kept in this repository as seed data | Rejected: personal data in a public repository |

## Consequences

- **One package for the math:** the same inputs give the same ladder in every app, and the curves are tested once (#1255).
- **One module, seven tables per app:** the API and the page are written and tested once and delivered by sync (#1268, [docs/level-menu.md](../level-menu.md)). Each app adds the tables with its own migration (an unchanged copy of the central SQL, checked by a delivered test), two lines of backend wiring, and its menu item. Adoption is tracked in #1257, and each app repo gets its own issue when its work starts.
- **More than one curve per goal:** a goal can mix kinds and curves. For example, workout-memo has per-lift 1RM on `log` and running pace on `log`, and health-log keeps body weight as a `hold` while body fat follows `log`.
- **Changing a default:** a change to the default timeline or the status thresholds is a change to this ADR and the package, not to each app.
