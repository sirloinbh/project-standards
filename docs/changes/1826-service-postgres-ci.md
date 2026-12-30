# 1826. PostgreSQL in the CI of a shared service

## What changed

A shared service can ask for a database in its CI with `ci` in `registry/projects.json`:

- `"postgres": true` starts the pinned PostgreSQL image and gives the tests `TEST_DATABASE_URL`.
- `"migration": true` also builds the service and runs its npm script `migrate:ci` twice on a second, empty database, so a migration that fails or cannot run again stops the merge. It needs `postgres`.

Both are off by default, and no service has them on yet. The reusable workflow gets the inputs `postgres-image` and `migration-check`; GitHub starts no service container when the image is empty.

## Decision

The migration step calls an npm script of the service instead of `node dist/migrate.js`, because each service needs other settings for it (shared-auth reads its whole config, shared-security its own database roles). The service keeps those test values next to its code.

## Follow-up

- sirloinbh/shared-billing#39: run the ledger tests in CI and fail when they are skipped there. The repo is private and cannot run CI now.
- sirloinbh/shared-auth#199: migration and sign-in tests on PostgreSQL.
