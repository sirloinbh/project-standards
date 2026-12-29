# 1786. Renaming a metric key in the Level setup keeps its results

## Why

The setup matched metrics by key. A changed key deleted the metric, and its recorded Lv0 results went with it, without a message. A form left open on another device did the same.

## What changed

- `PUT /api/level/setup` takes the `id` of each saved metric and updates that row. A metric without an id is matched by key, so an older open tab still works.
- A save that would delete a metric with results answers 409 and says how many, unless `confirmRemoved` lists that metric's id. Row locks make a result that is being recorded at that moment count too.
- The page asks first, in a dialog that names each metric and the number of results.
- Two metrics can swap keys in one save.

## In the apps

The request body changed, so each app's `docs/openapi.json` must be regenerated (`npm run openapi`) in its sync PR.

## Verification

- In a study-log checkout with these files: `standard-level.test.ts` with a real PostgreSQL 17 (11 pass), the page tests (6 pass), type checks and ESLint.
