// Tests the managed backend file templates/user-data/backend/src/standard/user-data.ts (#1350) against a fake pg pool
// that applies the same rules as the RLS policy of userDataSql: a row is visible and writable only when its user_id
// equals the transaction's app.user_id; the backup and restore run on a real PostgreSQL (#1785). Node runs the file directly by stripping the types.
import assert from 'node:assert/strict';
import test from 'node:test';
import { skipWithoutPostgres, startPostgres } from './temp-postgres.mjs';
import {
  crossUserProblems,
  exportUserBackup,
  restoreUserBackup,
  USER_SETTING,
  userDataSql,
  userIdOf,
  withUser,
} from '../../templates/user-data/backend/src/standard/user-data.ts';

/** A one-table pool. `leaky` skips the policy, like a table without RLS. */
function fakePool({ leaky = false } = {}) {
  const rows = [];
  const log = [];
  const pool = {
    rows,
    log,
    async connect() {
      let user;
      const db = {
        release() {
          log.push('release');
        },
        async query(text, values = []) {
          log.push(text.split(' ')[0]);
          if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [] };
          if (text.startsWith('SELECT set_config')) {
            assert.equal(values[0], USER_SETTING);
            user = values[1];
            return { rows: [] };
          }
          const visible = rows.filter((row) => leaky || row.user_id === user);
          if (text.startsWith('INSERT')) {
            if (!leaky && values[0] !== user) throw new Error('new row violates row-level security policy');
            rows.push({ id: rows.length + 1, user_id: values[0] });
            return { rows: [{ id: rows.length }] };
          }
          if (text.startsWith('SELECT count')) {
            const id = values[0];
            return { rows: [{ n: id === undefined ? visible.length : visible.filter((r) => r.id === id).length }] };
          }
          if (text.startsWith('UPDATE') || text.startsWith('DELETE')) {
            return { rows: visible.filter((row) => row.id === values[0]).map((row) => ({ id: row.id })) };
          }
          throw new Error(`unexpected ${text}`);
        },
      };
      return db;
    },
  };
  return pool;
}

const insert = async (db, userId) => (await db.query('INSERT INTO entries (user_id) VALUES ($1)', [userId])).rows[0].id;
const entries = (pool) => ({ table: 'entries', insert, userA: 'user-a', userB: 'user-b', pool });

test('withUser sets the user inside one transaction and always gives the connection back', async () => {
  const pool = fakePool();
  assert.equal(await withUser(pool, 'u1', async () => 'done'), 'done');
  assert.deepEqual(pool.log, ['BEGIN', 'SELECT', 'COMMIT', 'release']);
  pool.log.length = 0;
  await assert.rejects(withUser(pool, 'u1', async () => { throw new Error('boom'); }), /boom/);
  assert.deepEqual(pool.log, ['BEGIN', 'SELECT', 'ROLLBACK', 'release']);
  await assert.rejects(withUser(pool, '', async () => 1), /needs a user id/);
});

test('userIdOf returns the signed-in id and refuses a request without one', () => {
  assert.equal(userIdOf({ user: { id: 'u1' } }), 'u1');
  assert.throws(() => userIdOf({}), /No signed-in user/);
  assert.throws(() => userIdOf({ user: { id: '' } }), /No signed-in user/);
});

test('the migration adds the column, backfills the owner and turns on forced RLS, and checks its inputs', () => {
  const sql = userDataSql('entries', { owner: 'owner-1' });
  for (const part of [
    'ADD COLUMN IF NOT EXISTS user_id text',
    "SET user_id = 'owner-1' WHERE user_id IS NULL",
    'ALTER COLUMN user_id SET NOT NULL',
    'CREATE INDEX IF NOT EXISTS entries_user_id_idx',
    'ENABLE ROW LEVEL SECURITY',
    'FORCE ROW LEVEL SECURITY',
    "current_setting('app.user_id', true)",
    'WITH CHECK',
  ]) assert.ok(sql.includes(part), part);
  assert.throws(() => userDataSql('entries; DROP TABLE x', { owner: 'a' }), /plain table name/);
  assert.throws(() => userDataSql('entries', { owner: "a'; --" }), /owner id/);
});

test('the cross-user test passes for a table with the policy and names each leak for one without', async () => {
  const good = fakePool();
  assert.deepEqual(await crossUserProblems(good, entries(good)), []);
  const leaky = fakePool({ leaky: true });
  assert.deepEqual(await crossUserProblems(leaky, entries(leaky)), [
    "entries: user B can read user A's row",
    "entries: user B can update user A's row",
    "entries: user B can delete user A's row",
    'entries: user B can insert a row for user A',
    'entries: a request with no user sees rows',
  ]);
});

// The in-app backup and restore run on a real PostgreSQL (#1785), as a role that is neither superuser nor table owner.
const TABLES = ['notes', 'tags'];
const never = { connect: () => assert.fail('nothing may reach the database') };

test('a restore refuses a wrong file before it reaches the database', async () => {
  const refuses = (file, pattern, options) => assert.rejects(restoreUserBackup(never, 'u', TABLES, file, options), pattern);
  for (const file of [{}, null, [], { notes: [], tags: [] }, { version: 2, tables: {} }]) await refuses(file, /version is not supported/, { mode: 'replace' });
  await refuses({ version: 1 }, /no tables/);
  await refuses({ version: 1, tables: {} }, /incomplete, nothing was changed: notes is missing/, { mode: 'replace' });
  await refuses({ version: 1, tables: { notes: [] } }, /tags is missing/, { mode: 'replace' });
  await refuses({ version: 1, tables: { other: [] } }, /does not restore: other/);
  await refuses({ version: 1, tables: { notes: [1] } }, /not an object/);
  await refuses({ version: 1, tables: { notes: {} } }, /not a list/);
  await assert.rejects(exportUserBackup(never, 'u', ['notes; DROP TABLE x']), /plain table name/);
  await assert.rejects(exportUserBackup(never, 'u', []), /at least one table/);
});

test('backup and restore on a real PostgreSQL', { skip: skipWithoutPostgres }, async (t) => {
  const server = await startPostgres();
  t.after(() => server.stop());
  const admin = await server.pool().connect();
  t.after(() => admin.release());
  await admin.query('CREATE ROLE app LOGIN');
  /** A new database with the two tables, the policies, and the rights of docs/user-data.md. */
  const database = async (name) => {
    await admin.query(`CREATE DATABASE ${name}`);
    const db = await server.pool('postgres', name).connect();
    await db.query(`CREATE TABLE notes (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, title text NOT NULL, items jsonb NOT NULL DEFAULT '[]', labels text[],
        amount numeric, day date, at timestamptz, parent bigint REFERENCES notes(id), size int GENERATED ALWAYS AS (length(title)) STORED);
      CREATE TABLE tags (id serial PRIMARY KEY, note_id bigint NOT NULL REFERENCES notes(id));`);
    for (const table of TABLES) await db.query(userDataSql(table, { owner: 'owner' }));
    await db.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app; GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO app');
    t.after(() => db.release());
    return { admin: db, pool: server.pool('app', name) };
  };
  const add = (pool, user, title) => withUser(pool, user, async (db) => {
    const { id } = (await db.query("INSERT INTO notes (user_id, title, items, labels, amount, day, at) VALUES ($1, $2, '[1, {\"a\": [\"b\"]}]', '{x,\"y z\"}', 12345678901234567.89, '2026-01-01', '2026-01-01 00:00:00.123456+09') RETURNING id", [user, title])).rows[0];
    await db.query('UPDATE notes SET parent = id WHERE id = $1', [id]);
    await db.query('INSERT INTO tags (user_id, note_id) VALUES ($1, $2)', [user, id]);
    return Number(id);
  });
  const all = async (db, user) => (await db.query("SELECT (SELECT jsonb_agg(to_jsonb(n)::text ORDER BY id) FROM notes n WHERE user_id = $1) AS notes, (SELECT jsonb_agg(to_jsonb(g)::text ORDER BY id) FROM tags g WHERE user_id = $1) AS tags", [user])).rows[0];

  const source = await database('source');
  await add(source.pool, 'user-a', 'a1');
  await add(source.pool, 'user-b', 'b1');
  await add(source.pool, 'user-b', 'b2');
  // Through JSON, as the browser downloads and uploads it.
  const file = JSON.parse(JSON.stringify(await exportUserBackup(source.pool, 'user-b', TABLES)));

  await t.test('the export holds only this user\'s rows, with exact numbers', () => {
    assert.equal(file.version, 1);
    assert.deepEqual(file.tables.notes.map((r) => [r.id, r.title, r.amount]), [['2', 'b1', '12345678901234567.89'], ['3', 'b2', '12345678901234567.89']]);
    assert.equal(file.tables.tags.length, 2);
  });

  await t.test('a restore into an empty database gives the same rows, and the next create gets a new id', async () => {
    const target = await database('target');
    assert.deepEqual(await restoreUserBackup(target.pool, 'user-b', TABLES, file), { notes: 2, tags: 2 });
    assert.deepEqual(await all(target.admin, 'user-b'), await all(source.admin, 'user-b'));
    assert.equal(await add(target.pool, 'user-b', 'new'), 4);
    await assert.rejects(restoreUserBackup(target.pool, 'user-b', TABLES, file), /empty tables/);
  });

  await t.test('a replace restore changes only this user, takes over the rows of a foreign file, and never moves a counter back', async () => {
    const target = await database('shared');
    for (let i = 1; i <= 5; i++) await add(target.pool, 'user-a', `a${i}`);
    const before = await all(target.admin, 'user-a');
    const foreign = { version: 1, tables: { notes: [{ id: 9, user_id: 'user-a', title: 'x' }], tags: [] } };
    assert.deepEqual(await restoreUserBackup(target.pool, 'user-b', TABLES, foreign, { mode: 'replace' }), { notes: 1, tags: 0 });
    assert.deepEqual(await all(target.admin, 'user-a'), before);
    assert.equal((await target.admin.query("SELECT count(*)::int AS n FROM notes WHERE user_id = 'user-b' AND id = 9")).rows[0].n, 1);
    assert.equal(await add(target.pool, 'user-a', 'a6'), 10);
    // The restored id is lower than the ids user-a already has, which this user cannot see.
    await withUser(target.pool, 'user-b', (db) => db.query('DELETE FROM notes'));
    await target.admin.query("DELETE FROM tags WHERE note_id = 1; DELETE FROM notes WHERE id = 1");
    await restoreUserBackup(target.pool, 'user-b', TABLES, { version: 1, tables: { notes: [{ id: 1, title: 'low' }], tags: [] } });
    assert.equal(await add(target.pool, 'user-a', 'a7'), 11);
  });

  await t.test('a refused restore changes nothing', async () => {
    const before = await all(source.admin, 'user-b');
    const replace = (tables) => restoreUserBackup(source.pool, 'user-b', TABLES, tables, { mode: 'replace' });
    await assert.rejects(replace({}), /not supported/);
    await assert.rejects(replace({ version: 1, tables: { notes: [] } }), /tags is missing/);
    await assert.rejects(replace({ version: 1, tables: { notes: [{ id: 50, title: 'x', 'a; DROP TABLE x': 1 }], tags: [] } }), /column notes does not have/);
    await assert.rejects(replace({ version: 1, tables: { notes: [{ id: 1, title: 'taken by user-a' }], tags: [] } }), /duplicate key/);
    await assert.rejects(replace({ version: 1, tables: { notes: [{ id: '9223372036854775807', title: 'x' }], tags: [] } }), /too high/);
    assert.deepEqual(await all(source.admin, 'user-b'), before);
    assert.equal(await add(source.pool, 'user-b', 'next'), 4);
  });
});
