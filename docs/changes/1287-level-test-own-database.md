# #1287 Keep the synced Level DB tests off the test template database

## Why

money-ledger clones its migrated test database (`TEST_DATABASE_URL`, `money_test`) for each test file with `CREATE DATABASE ... TEMPLATE`, and PostgreSQL refuses that while another session is connected to the template. The two DB tests in the managed `standard-level.test.ts` (#1268, #1283) opened pools on `TEST_DATABASE_URL` itself and made schemas there, so a parallel file failed with "Cannot copy money_test: another session is connected to it" (money-ledger#434, `ci / verify`).

## Changes

| File | Change |
|---|---|
| `templates/app/backend/test/standard-level.test.ts` | `ownDatabase(t)`: each DB test creates an empty database of its own through the `postgres` maintenance database, loads `level-tables.sql` into schemas there, and drops it with `WITH (FORCE)` at the end. No test connects to the `TEST_DATABASE_URL` database |

No other managed test uses `TEST_DATABASE_URL` directly (checked with a search of `templates/`).

## Tests

- In a money-ledger worktree on the sync branch of #434, PostgreSQL 17, `money_test` migrated as the template: backend `npm test` 813 tests, 811 pass, both Level DB tests pass, no "another session" error, and no `level_test_*` or clone database is left. The 2 failures are keyword-rule tests that compare sort order of Korean and Latin names; they depend on the local database's collation and do not touch the Level tables.
- Backend `typecheck`, ESLint, Prettier pass.
