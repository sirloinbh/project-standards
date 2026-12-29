# 1784. Dump and row counts from one snapshot

## What changed

| File | Content |
|---|---|
| `templates/deploy/deploy/backup.sh.tmpl` | A `psql` session opens a `REPEATABLE READ` transaction and exports its snapshot. `pg_dump --snapshot` reads that snapshot, and the row counts are taken in the same session afterwards |
| `scripts/test/deploy-backup-snapshot.test.mjs` | Runs `backup.sh dump` and `verify` on a real PostgreSQL, with rows written after the snapshot and again after `pg_dump` |
| `docs/runbooks/backup-restore.md` | A row count difference is now always a real one |

## Decisions

- **The dump never depends on the session.** If the session cannot start, the dump is taken as before and has no `.counts` file, which the next restore check reports. This is the rule the script already had for a failed count.
- **`pgboss` stays in the comparison.** With one snapshot there is no reason to leave it out.
- The transaction stays open while `pg_dump` runs. It is read only and holds back only the cleanup of dead rows for that time, as `pg_dump` itself does.

## Verification

- The new test fails with the old script (it counted 3 and 4 rows where the dump had 1 and 2) and passes with the new one. A `.counts` file that really differs still fails the check.
- The existing backup tests pass with a fake session.
- Not checked: a dump on the server. The first nightly dump after the sync shows it (`*.counts` beside the dump, and the Sunday restore check).
