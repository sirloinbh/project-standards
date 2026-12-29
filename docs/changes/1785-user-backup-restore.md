# 1785. A per-user restore that works on real tables

## What changed

| File | Content |
|---|---|
| `templates/user-data/backend/src/standard/user-data.ts` | `restoreUserBackup` inserts through `jsonb_populate_recordset` with `OVERRIDING SYSTEM VALUE`, moves the id counters on, and refuses an incomplete file before a replace deletes anything. `exportUserBackup` writes a format version, reads all tables from one snapshot and lets PostgreSQL write the values |
| `scripts/test/temp-postgres.mjs` | Starts a throwaway PostgreSQL server for a test from the installed binaries, and a small client. No npm package |
| `scripts/test/backend-user-data.test.mjs` | The backup and restore tests run on that server, as a role that is neither superuser nor table owner |

## Decisions

- **The counter only moves up.** `max(id)` runs under row-level security and does not see other users' rows, so a plain `setval(max(id))` could move the shared counter back below their ids.
- **An id in the upper half of the counter's range is refused.** The counter is shared by all users, so one file with the highest possible id would stop every later insert.
- **A column the table does not have is an error**, not dropped in silence. Generated columns are left to the database.
- **The file format changed** to `{ version: 1, tables }`. No app calls the helper yet (checked in 11 app repos on 2026-12-30), so no old file exists.
- CI fails, and does not skip, when a runner has no PostgreSQL.

## Verification

- `node --test scripts/test/backend-user-data.test.mjs` on PostgreSQL 17: a round trip with an identity id, a `jsonb` array, a text array, a 19-digit number and microseconds; the next insert gets a new id; `{}` and a file without one table change nothing.
- `restoreLevel` in `level.ts` was not changed.
