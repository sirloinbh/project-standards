# #1287 Keep the synced Level backup test off the test template database

## Why

`backend/test/standard-level.test.ts` (#1268, #1283) opened pools directly on `TEST_DATABASE_URL`. In an app that is the migrated template (`money_test`) that `testDatabase()` clones with `CREATE DATABASE ... TEMPLATE`. PostgreSQL refuses that copy while any session is connected to the template, so `ci / verify` failed in `backend/test/suggestions.integration.test.ts` on money-ledger sync PR #434 (also after a rerun) whenever the two files ran at the same time.

## Changes

| File | Change |
|---|---|
| `templates/app/backend/test/standard-level.test.ts` | New `scratchDatabase(t)`: connects to the maintenance database `postgres`, creates an empty database `level_test_<pid>_<hex>` and drops it after the test (plain `DROP`, retried while backends close, `FORCE` only after about 5 s). Both DB tests use it; the template is never connected to. The helper does not import the app's `testDatabase()`, because that file is app-owned and differs per app |
| `scripts/test/synced-tests-template-db.test.mjs` | Guard: no managed backend test may build a pool with `connectionString: process.env.TEST_DATABASE_URL`. Reading the variable to skip a test or to derive another URL is fine |

The other managed tests (`standard-api.test.ts`, `standard-migrations.test.ts`) do not use `TEST_DATABASE_URL` for a connection.

## Tests

- Clean money-ledger clone at the sync PR #434 head (`chore/standards-sync-f50c6ad`), PostgreSQL 17 migrated to `062_level_tables.sql`, `--test-concurrency=4`: with the old test, `suggestions.integration.test.ts` fails with `Cannot copy money_test: another session is connected to it`; with the new test, `standard-level.test.ts`, `suggestions.integration.test.ts` and `test-database.integration.test.ts` pass (18 pass, 0 fail, 0 skipped), and only `postgres`, `money_test`, `template0`, `template1` remain afterwards. Prettier, ESLint and `tsc --noEmit` pass on the new test.
- `node --test scripts/test/synced-tests-template-db.test.mjs`
- `npm run check`

After the merge, the next sync wave brings the test to the apps; money-ledger#434 or its successor should go green.
