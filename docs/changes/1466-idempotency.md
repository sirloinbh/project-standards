# #1466 Shared Idempotency-Key middleware for create routes

Create routes could add a duplicate on a double tap or a retry; only 2 routes in 2 apps read a key (the research in `docs/research/offline-input.md`, #1317, counts about 75 unprotected create routes in three apps). This adds the shared module, in the same shape as `features.webPush` (#1315).

| File | Change |
|---|---|
| `templates/idempotency/backend/src/standard/idempotency.ts` | New managed file: `IDEMPOTENCY_SQL`, `idempotent(db, options)`, `purgeExpiredKeys(db)`. Keys are scoped per user, method and route path; a 2xx answer is stored before it is sent and replayed for a repeat; a different body is 422, a running first request is 409; a non-2xx answer or a closed connection gives the key back; stale claims can be taken over after 60 s; rows expire after a day |
| `registry/projects.schema.json` | Optional `features.idempotency` (off when unset) |
| `sync.config.json` | One `featureTemplates` entry: `idempotency` |
| `docs/idempotency.md`, `docs/directory-rules.md` | How it behaves and how an app adopts it |
| `scripts/test/backend-idempotency.test.mjs` | 13 tests with a fake pool and fake Express objects, and a sync test that the flag delivers the file |

The SQL was also run against PostgreSQL 17 (the claim returns a row once, then none). No app turns the flag on here: money-ledger#446, cert-manager#282 and plan-routine#405 each adopt it in their own PR. `backend/src/standard/**` is already in the apps' knip ignore list, so the unused exports do not fail knip.
