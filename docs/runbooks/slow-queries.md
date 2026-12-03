# Slow queries: pg_stat_statements and EXPLAIN ANALYZE

The daily server report (`deploy/report.sh`, #285) lists the five statements that took the most total time in the app's database, when the `pg_stat_statements` extension is on (#1343). Run `bash deploy/report.sh queries` on the server to print them any time. When the extension is off it says `pg_stat_statements not enabled`, and the daily report adds nothing.

## Turn it on for one app

Each step is for the app repo that owns its `compose.yaml` (it is not a synced file). Enabling restarts the app's Postgres container on the next deploy, so do it in its own PR and watch that deploy. `[User]` marks the step that needs the user's go.

1. In the app's `compose.yaml`, give the `db` service a startup command that loads the library: `command: ["postgres", "-c", "shared_preload_libraries=pg_stat_statements", "-c", "pg_stat_statements.track=top"]`.
2. Add a numbered migration that creates the extension: `CREATE EXTENSION IF NOT EXISTS pg_stat_statements;` (safe to run again; database.md section 2). The official `postgres` image already ships the extension.
3. `[User]` Merge and deploy. The deploy restarts the database container once, which takes a few seconds of downtime.
4. After a day, `bash deploy/report.sh queries` shows the top statements, and the daily report carries them.

The counters reset when the database container restarts, and `SELECT pg_stat_statements_reset();` clears them by hand.

## Read a slow statement with EXPLAIN ANALYZE

1. Copy the statement from the report. Values appear as `$1`, `$2`; substitute real values from the app code.
2. On the server, open psql in the database container: `docker exec -it <db container> psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"`.
3. Run `EXPLAIN (ANALYZE, BUFFERS) <statement>;` inside a transaction you roll back when the statement writes: `BEGIN; EXPLAIN (ANALYZE, BUFFERS) ...; ROLLBACK;`.
4. Read it from the inside out:
   - `Seq Scan` on a big table with a filter: the table is read in full. A full-history scan is the usual cost in these apps; an index on the filter column, or a narrower date range, fixes it.
   - `actual time` against `rows`: a node that returns few rows but takes long is where the time goes.
   - `Rows Removed by Filter` much larger than the rows returned: the filter is not selective enough for an index scan.
   - `Buffers: read=` high on every run: the data does not stay in memory.
5. Fix it in a numbered migration (an index; see the safe patterns in database.md section 9) or in the query, then compare the same statement's `mean` in the next report.
