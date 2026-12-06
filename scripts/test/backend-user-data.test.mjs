// Tests the managed backend file templates/user-data/backend/src/standard/user-data.ts (#1350) against a fake pg pool
// that applies the same rules as the RLS policy of userDataSql: a row is visible and writable only when its user_id
// equals the transaction's app.user_id. Node runs the file directly by stripping the types.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  crossUserProblems,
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
