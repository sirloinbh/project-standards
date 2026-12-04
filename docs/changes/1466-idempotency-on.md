# #1466 Turn features.idempotency on for three apps

`registry/projects.json`: `features.idempotency: true` for money-ledger, cert-manager and plan-routine, the apps with the create-route cards sirloinbh/money-ledger#446, sirloinbh/cert-manager#282 and sirloinbh/plan-routine#405. The next sync PR delivers `backend/src/standard/idempotency.ts` to each; the file is not used until the app's own PR adds the migration and the middleware (knip ignores `backend/src/standard/**`). `scripts/test/fixtures/sync-snapshot.json` lists the new file for the three apps.
