# #1283 Back up the Level data with one central helper

## Why

The 7 Level tables (#1268) are in the daily server dump, but each app's own JSON backup handled them differently: workout-memo left them out, money-ledger#426 listed them as entered data, and dev-career-portfolio#344 skipped them so older files still load. A restore from the app screen did not bring the goal and plan back in every app.

## Changes

| File | Change |
|---|---|
| `templates/app/backend/src/standard/level.ts` | `LEVEL_TABLES` (foreign-key order), the `levelBackup` schema of the optional `level` section, `exportLevel(db)` (rows as `to_jsonb`, ids included), and `restoreLevel(db, backup, mode)`: it runs in the caller's transaction, locks the 7 tables, `replace` deletes the Level rows first, `merge` restores only into empty Level tables, ids are kept and the id counters move past them, and columns missing from an older file take their defaults |
| `templates/app/backend/test/standard-level.test.ts` | The schema rejects a bad section with English messages; a backup restored into a second schema gives the same `GET /api/level` view, a new row after the restore gets a free id, merge into a database with a plan changes nothing, replace swaps it, and an empty section clears it |
| `docs/level-menu.md` | Step 6: how an app adds the `level` section to its backup |

Each app wires the section into its own backup in its own PR after sync.

## Tests

- In a workout-memo worktree with the two files copied in, against PostgreSQL 17 migrated to `026_level_tables.sql`: `standard-level.test.ts` 10 pass, 0 skipped (the route test and the new backup test ran). Backend `typecheck`, ESLint, and Prettier pass.
