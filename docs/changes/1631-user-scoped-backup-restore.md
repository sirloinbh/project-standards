# 1631 Scope the in-app backup and restore to the signed-in user

- Added `exportUserBackup` and `restoreUserBackup` to `templates/user-data/backend/src/standard/user-data.ts` (synced to apps with `features.userData`).
- The export holds only the signed-in user's rows (`withUser` plus `WHERE user_id = $1`). The restore runs in one transaction as the signed-in user, rewrites every `user_id` to that user, supports `mode: 'empty'` (default) and `'replace'`, and checks table and column names.
- The whole-database dump in `backup.sh` is unchanged: it stays an owner-role job.
- Tests: `scripts/test/backend-user-data.test.mjs` (two users, export, restore, input checks). Docs: `docs/user-data.md`.
- Apps adopt it in their user-scope cards (money-ledger#444, mock-trading#26, study-log#577, cert-manager#276, life-journal#323).
- Known limit: a restore keeps the ids from the file, so serial ids that collide with another user's rows fail the insert (nothing is written). Apps with shared serial ids map ids themselves; see docs/user-data.md.
