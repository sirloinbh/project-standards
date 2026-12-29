// backup.sh against a real PostgreSQL (#1784): the dump and its row counts come from one snapshot, so a job that writes
// during the dump does not fail the restore check. Only docker is fake: it runs the same command here instead.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { backupRun, canRunBackup } from './deploy-backup-helpers.mjs';
import { pgBin, skipWithoutPostgres, startPostgres } from './temp-postgres.mjs';

const posix = (p) => p.split(path.sep).join('/').replace(/^([A-Za-z]):/, (_, d) => (process.platform === 'win32' ? `/${d.toLowerCase()}` : `${d}:`));

test('rows written during the dump do not fail the restore check, and a different restore still does', { skip: skipWithoutPostgres || (!canRunBackup && 'bash or gzip not found') }, async (t) => {
  const server = await startPostgres();
  t.after(() => server.stop());
  const db = await server.pool().connect();
  t.after(() => db.release());
  await db.query("CREATE SCHEMA pgboss; CREATE TABLE pgboss.job (id int); CREATE TABLE entries (id int); INSERT INTO entries VALUES (1), (2); INSERT INTO pgboss.job VALUES (1)");
  await db.query('CREATE DATABASE restore_check');
  // Each write happens where the old script went wrong: after the snapshot but before pg_dump, and after pg_dump.
  const write = 'psql -q -U postgres -d postgres -c "insert into pgboss.job values (2); insert into entries values (3)"';
  const dockerTool = [
    `export PATH="${posix(pgBin)}:$PATH" PGHOST=127.0.0.1 PGPORT=${server.port} POSTGRES_USER=postgres POSTGRES_DB=postgres`,
    'case "$1 $2" in "ps -q") echo cid; exit ;; "inspect --format") echo postgres:17; exit ;; "run -d"|"rm -f") exit ;; esac',
    'shift; if [ "$1" = -i ]; then shift; fi; shift',
    'if [ "$1" = pg_isready ]; then exit 0; fi',
    `if [[ "$*" == *pg_dump* ]]; then ${write}; "$@" || exit 1; ${write}; exit 0; fi`,
    // psql for Windows ends its lines with \r\n.
    "set -o pipefail; \"$@\" | sed -u 's/\\r$//'",
  ];
  const dumped = backupRun(['dump'], { dockerTool });
  assert.equal(dumped.status, 0, dumped.stderr);
  assert.doesNotMatch(dumped.stderr, /row counts failed/);
  const [counts, dump] = dumped.files.map((name) => dumped.contents[name]);
  assert.equal(counts.toString(), 'pgboss.job|1\npublic.entries|2\n', 'the counts are those of the snapshot');
  assert.equal((await db.query('SELECT count(*)::int AS n FROM entries')).rows[0].n, 4, 'the rows were written meanwhile');

  const verify = (countText) =>
    backupRun(['verify'], {
      dockerTool,
      setup: ({ write: put }) => {
        put('study-2026-10-26-033000.sql.gz', dump);
        put('study-2026-10-26-033000.counts', countText);
      },
    });
  const ok = verify(counts);
  assert.equal(ok.status, 0, ok.stderr + ok.stdout);
  assert.match(ok.stdout, /restore check passed: .*, 2 tables/);

  await db.query('DROP DATABASE restore_check');
  await db.query('CREATE DATABASE restore_check');
  const bad = verify('pgboss.job|1\npublic.entries|3\n');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /row counts of .* differ/);
});

test('a session that cannot start leaves the dump without row counts, and the script goes on', { skip: !canRunBackup && 'bash or gzip not found' }, () => {
  const r = backupRun(['dump'], { failSnapshot: true });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.files.map((f) => f.replace(/^study-[\d-]+/, '')), ['.sql.gz']);
  assert.match(r.stderr, /row counts failed/);
});
