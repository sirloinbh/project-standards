# #1287 Keep the synced Level DB tests off the test template database

## Why

money-ledger clones its migrated test database (`TEST_DATABASE_URL`, `money_test`) for each test file with `CREATE DATABASE ... TEMPLATE`, and PostgreSQL refuses that while another session is connected to the template. The two DB tests in the managed `standard-level.test.ts` (#1268, #1283) opened pools on `TEST_DATABASE_URL` itself and made schemas there, so a parallel file failed with "Cannot copy money_test: another session is connected to it" (money-ledger#434, `ci / verify`).

## Changes

| File | Change |
|---|---|
| `templates/app/backend/test/standard-level.test.ts` | `ownDatabase(t)`: each DB test creates an empty database of its own through the `postgres` maintenance database, loads `level-tables.sql` into schemas there, and drops it at the end. No test connects to the `TEST_DATABASE_URL` database |

No other managed test uses `TEST_DATABASE_URL` directly (checked with a search of `templates/`).

## Tests

- In a money-ledger worktree on the sync branch of #434, PostgreSQL 17, `money_test` migrated as the template: backend `npm test` 813 tests, 811 pass, both Level DB tests pass, no "another session" error, and no `level_test_*` or clone database is left. The 2 failures are keyword-rule tests that compare sort order of Korean and Latin names; they depend on the local database's collation and do not touch the Level tables.
- Backend `typecheck`, ESLint, Prettier pass.

## Follow-up: no forced drop

The first version dropped the database `WITH (FORCE)`. In CI (study-log#531, life-journal#313, money-ledger#434, dev-career-portfolio#347) that sometimes killed a pool session that was still closing, because `pool.end()` returns before the server has closed the sessions, and the backup test failed with "terminating connection due to administrator command". The drop now waits: it retries for up to 5 seconds while PostgreSQL answers 55006 (a session is still connected), and each pool has a no-op `error` listener so an idle connection the server ends cannot crash the test process.

- In a study-log worktree on the #531 sync branch: `standard-level.test.ts` 10 runs in a row, 10 pass each, no `level_test_*` database left; the full backend suite twice, 447 pass, 0 skipped.
