# #1341 Check migrations for locking statements and empty-table-only statements

## Change

- `scripts/migration-lint.mjs` (delivered as `.standards/migration-lint.mjs`): warns on `CREATE INDEX` on an existing table, `NOT NULL` columns without a default, volatile defaults, type changes, constraints without `NOT VALID`, `SET NOT NULL` and `LOCK TABLE`. Statements on a table created in the same file are skipped. Warnings only.
- `scripts/migration-seeded-check.sh` (delivered as `.standards/migration-seeded-check.sh`): applies the newest migration to a scratch database loaded from the app's `database/seed.sql`; skipped without a seed file; warns on failure.
- `reusable-app-ci.yml`: a verify step after the DB migration (lint on the changed migration files of a pull request, then the seeded check); the verify checkout takes two commits so the base is known.
- `docs/conventions/database.md` section 9: the safe migration patterns.
- `scripts/test/migration-lint.test.mjs`: a test migration with a locking statement produces a warning, and the exit code stays 0.

## Why

With real users (#1302) a locking migration, or one that only works on an empty table, becomes an outage. The existing CI already applies every file twice on an empty database (database.md section 5).

## Notes

- No app has a `database/seed.sql` yet, so the seeded step skips everywhere until an app adds one.
- Only changed files are linted, so old migrations do not produce warnings on every PR.

## Verification

- `npm run check`; `UPDATE_SNAPSHOT=1 npm test` for the two new delivered files.
