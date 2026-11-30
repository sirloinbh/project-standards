# #1287 Guard against managed tests that connect to the test template database

## Why

The fix for #1287 (`1287-level-test-own-database.md`) made the Level DB tests use a database of their own. Nothing stopped a later managed test from opening a pool on `TEST_DATABASE_URL` again, which breaks `testDatabase()` clones in app CI the same way.

## Changes

| File | Change |
|---|---|
| `scripts/test/synced-tests-template-db.test.mjs` | For every `.ts` file under `templates/app/backend/test/`, fails when a line builds a pool with `connectionString: process.env.TEST_DATABASE_URL`. Reading the variable to skip a test or to derive another URL is allowed |

## Tests

- `node --test scripts/test/synced-tests-template-db.test.mjs`: 5 pass.
- The merged `standard-level.test.ts` was run in a clean money-ledger clone at the #434 sync head (PostgreSQL 17, `--test-concurrency=4`) with `suggestions.integration.test.ts` and `test-database.integration.test.ts`: 18 pass, 0 fail, 0 skipped, no database left behind. With the old test the same run fails with `Cannot copy money_test: another session is connected to it`.
- `npm run check`
