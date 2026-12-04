# #1473 Fix the backend coverage step

## Why

The job summary said "backend: no coverage numbers found" in every app. The step ran `npm run test -w backend -- --experimental-test-coverage`; the apps' test script is `tsx --test test/*.test.ts`, so the flag came after the file globs and node:test treated it as another argument. `NODE_OPTIONS` rejects the flag ("not allowed in NODE_OPTIONS"), so the flag has to be inserted into the script.

## Changes

| File | Change |
|---|---|
| `scripts/coverage-command.mjs` | `withCoverage(script)` inserts the flag right after the first `--test` (also with `--test-concurrency=N` and `node --import tsx --test`); prints the command, exit 1 when the script has no `--test` |
| `templates/index.json` | Vendors it as `.standards/coverage-command.mjs` for the `app` profile |
| `.github/workflows/reusable-app-ci.yml` | The coverage step runs the built command from `backend/` with `node_modules/.bin` on the path; without a `--test` script it falls back to the old command |
| `scripts/test/coverage-command.test.mjs`, sync snapshot | Tests |

## Verification

In a study-log clone the same lines print the report and `coverage-summary.mjs` reads "backend: lines 45.8%, branches 82.3%, functions 14.89%". `npm run check` passes.
