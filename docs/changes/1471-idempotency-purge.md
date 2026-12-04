# Schedule the purge of expired idempotency keys (#1471)

- `templates/idempotency/backend/src/standard/idempotency.ts`: new `schedulePurge(db, { everyMs, onError })`. It runs `purgeExpiredKeys` once at start and every 6 hours, never keeps the process alive (`unref`), sends a failure to `onError` (default: a console warning) and returns a stop function.
- `scripts/test/backend-idempotency.test.mjs`: a fake-timer test (rows expired at start and on a tick are deleted, a failing purge is reported, a stopped timer runs nothing).
- `docs/idempotency.md`: adoption step 5 now says to call `schedulePurge(pool)` from `server.ts` and that it is required; new step 6 says to add `idempotency_keys` to a backup or export that lists every table (money-ledger's `excludedTables`).

The adopting apps (plan-routine, money-ledger, cert-manager) call `schedulePurge(pool)` in their `server.ts` after the next sync PR delivers the file.
