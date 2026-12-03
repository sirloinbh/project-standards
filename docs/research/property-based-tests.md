# Property-based tests on pure domain logic (#1339)

## What was done

`scripts/test/goal-levels-properties.test.mjs` tests `@sirloinbh/goal-levels` (ADR-0032) with 300 random cases per property from a seeded generator (mulberry32, seed 20261203). It uses `node:test` only: the card allowed a tiny generator instead of fast-check, and the module is pure with no imports, so no dependency is needed. It runs in `npm test`, so it runs in CI on every PR.

| Property | Catches |
|---|---|
| `roundToUnit` is idempotent, lands on a multiple of the unit, moves a value at most half a unit | rounding at boundaries, float noise |
| `levelTargets` starts at the baseline, ends at the final value, stays between them and never turns back (12 values) | wrong curve end points, a swapped direction |
| `replan` keeps targets of Lv0 to Lv k, ends at the unchanged final value, and heads from the actual value to it | a re-plan that moves history or the final goal |
| a higher rate never gets a lower `statusOf` | threshold order mistakes |
| `levelRate` is the lowest known rate and skips missing ones | a switched min and max |
| `levelDates` gives 12 contiguous periods; each yearly level splits into 8 contiguous blocks that end with the level, plans of 84 days | gaps, overlaps and off-by-one days in the calendar |

A failing case prints its index, the seed and the input as JSON, so it can be replayed.

## Result

All six properties passed on the first run with 300 cases each: no bug was found in the current package. The value is the guard for later changes (the example-based tests in `goal-levels.test.mjs` stay, they pin exact numbers).

## Recommendation

- **Spread it to modules that are pure and have rules that hold for any input**: rounding and unit conversion, date and period math, ranking and streaks, CSV and backup round trips (write then read gives the same data). These are the places where reviews found boundary bugs.
- **Do not spread it to routes, queries or React components**: their rules are about the database and the screen, not about all inputs.
- **No new dependency yet.** A 25-line generator is enough while the inputs are numbers and dates. Adopt fast-check through the dependency policy only when a test needs shrinking of structured inputs (nested objects), because a failing random case is then hard to read.
- For an app pilot, the next candidate is workout-memo progression (`backend/src/progress.ts`): the properties "volume never decreases when a set is added" and "a record is never lower than an earlier one". That needs the app repo and belongs to the app's lane.
