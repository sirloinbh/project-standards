# #1343 List each app's slowest queries in the daily report

## Change

- `templates/deploy/deploy/report.sh.tmpl`: the sent report adds the top 5 statements by total time from `pg_stat_statements` (read-only, through the app's db container) when the extension answers, and adds nothing when it does not. A new `report.sh queries` command prints them, or `pg_stat_statements not enabled`. The one-line `line` output is unchanged.
- `docs/runbooks/slow-queries.md` (runbook template): how to turn the extension on per app, and how to read EXPLAIN ANALYZE on the server.
- Tests (`deploy-report.test.mjs`): the statements appear when the fake db answers and the report is unchanged when it fails. `deploy-report-helpers.mjs` runs the script from a file, because on Windows a `-c` argument over about 8000 characters is cut off.

## Not done here (decision: coordinator)

- The `compose.yaml` change per app (`shared_preload_libraries`) and the `CREATE EXTENSION` migration: enabling restarts each production Postgres on deploy, so it waits for the user's go. The how-to is in the runbook.

## Verification

- `npm run check`; `UPDATE_SNAPSHOT=1 npm test` is not needed (no file list change).
