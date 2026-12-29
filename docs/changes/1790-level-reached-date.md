# 1790. A Level that was met on time stays on time

## Why

The reached day of a level was its latest result. An Lv2 item completed after Lv1 ended, or a new measurement of the same level, turned an on-time Lv1 into "late".

## What changed

- `buildLadder` takes the first day each metric met the level and uses the latest of those days for "late".
- For a milestone metric only the items up to the level count, each with its first completion. The measured day in the answer follows the same items.
- For curve and hold metrics it is the first result at the level that meets the current target or band.
- A level whose latest result no longer meets the target is still not reached, as before.

## Verification

- In a study-log checkout with these files: `standard-level.test.ts` with a real PostgreSQL 17 (12 pass, with later items and later measurements), type checks and ESLint.
