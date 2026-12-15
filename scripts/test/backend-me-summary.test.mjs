// Tests the managed backend file templates/me-summary/backend/src/standard/me-summary.ts (#1600) against an in-memory
// fake of the pg pool and of Express's request and response.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkTables,
  ME_SUMMARY_PATH,
  meSummaryHandlers,
  readSummary,
  registerMeSummary,
  sameToken,
  SERVICE_SUMMARY_PATH,
} from '../../templates/me-summary/backend/src/standard/me-summary.ts';

// Rows per table and user, as the database would hold them with the policy applied.
function fakePool(data) {
  const log = [];
  const pool = {
    log,
    async connect() {
      let user;
      return {
        async query(text, values = []) {
          log.push(text);
          if (text.startsWith('SELECT set_config')) {
            user = values[1];
            return { rows: [] };
          }
          const match = /FROM "([a-z_]+)" WHERE user_id = \$1/.exec(text);
          if (!match) return { rows: [] };
          assert.equal(values[0], user, 'the query names the same user as the setting');
          const rows = data[match[1]]?.[user] ?? [];
          const last = rows.length ? rows.reduce((a, b) => (a > b ? a : b)) : null;
          return { rows: [{ n: rows.length, last: /max\(/.test(text) ? last : null }] };
        },
        release() {},
      };
    },
  };
  return pool;
}

const data = {
  textbooks: { 'user-a': ['2026-12-01T00:00:00Z', '2026-12-10T00:00:00Z'], 'user-b': ['2026-12-12T00:00:00Z'] },
  attempts: { 'user-a': [1, 2, 3] },
};
const tables = [['textbooks', 'updated_at'], ['attempts']];
const now = new Date('2026-12-15T00:00:00Z');

function reply() {
  const res = { headers: {} };
  return Object.assign(res, {
    status(code) {
      res.code = code;
      return res;
    },
    set(name, value) {
      res.headers[name] = value;
      return res;
    },
    json(body) {
      res.body = body;
      return res;
    },
  });
}

test('a summary holds counts and times only, for the one user asked about', async () => {
  const summary = await readSummary(fakePool(data), 'study-log', tables, 'user-a', now);
  assert.deepEqual(summary, {
    app: 'study-log',
    generatedAt: '2026-12-15T00:00:00.000Z',
    total: 5,
    lastActivityAt: '2026-12-10T00:00:00.000Z',
    tables: [
      { table: 'textbooks', count: 2, lastActivityAt: '2026-12-10T00:00:00.000Z' },
      { table: 'attempts', count: 3, lastActivityAt: null },
    ],
  });
  const other = await readSummary(fakePool(data), 'study-log', tables, 'user-b', now);
  assert.equal(other.total, 1);
  const nobody = await readSummary(fakePool(data), 'study-log', tables, 'user-c', now);
  assert.deepEqual([nobody.total, nobody.lastActivityAt], [0, null]);
});

test('the user is set for the transaction and the read cannot write', async () => {
  const pool = fakePool(data);
  await readSummary(pool, 'x', tables, 'user-a', now);
  assert.equal(pool.log[0], 'BEGIN READ ONLY');
  assert.match(pool.log[1], /set_config/);
  assert.equal(pool.log.at(-1), 'COMMIT');
  assert.ok(!pool.log.some((text) => /SELECT \*|content|body/.test(text)), 'no row content is selected');
});

test('table and column names are plain identifiers, listed once', () => {
  assert.throws(() => checkTables([]), /at least one/);
  assert.throws(() => checkTables([['notes; DROP TABLE x']]), /plain table name/);
  assert.throws(() => checkTables([['notes', 'a" or "1']]), /plain column name/);
  assert.throws(() => checkTables([['notes'], ['notes']]), /twice/);
  assert.doesNotThrow(() => checkTables([['notes', 'updated_at']]));
});

test('a user id with odd characters is refused before any query', async () => {
  const pool = fakePool(data);
  await assert.rejects(readSummary(pool, 'x', tables, "a'; --", now), /not a user id/);
  assert.equal(pool.log.length, 0);
});

test('the signed-in route answers the user own summary and 401 without one', async () => {
  const handlers = meSummaryHandlers({ app: 'study-log', pool: fakePool(data), tables, now: () => now });
  const anon = reply();
  handlers.mine({}, anon, assert.fail);
  assert.equal(anon.code, 401);
  const res = reply();
  await new Promise((resolve, reject) => {
    const done = res.json.bind(res);
    res.json = (body) => (done(body), resolve());
    handlers.mine({ user: { id: 'user-a' } }, res, reject);
  });
  assert.equal(res.body.total, 5);
  assert.equal(res.headers['cache-control'], 'private, no-store');
});

test('the service route needs the token and a plain user id', async () => {
  const handlers = meSummaryHandlers({ app: 'x', pool: fakePool(data), tables, serviceToken: 's3cret', now: () => now });
  const ask = (headers, userId) =>
    new Promise((resolve, reject) => {
      const res = reply();
      const done = res.json.bind(res);
      res.json = (body) => (done(body), resolve(res));
      handlers.forUser({ headers, params: { userId } }, res, reject);
    });
  assert.equal((await ask({}, 'user-a')).code, 401);
  assert.equal((await ask({ authorization: 'Bearer wrong' }, 'user-a')).code, 401);
  assert.equal((await ask({ authorization: 's3cret' }, 'user-a')).code, 401);
  assert.equal((await ask({ authorization: 'Bearer s3cret' }, "a b")).code, 400);
  const ok = await ask({ authorization: 'Bearer s3cret' }, 'user-b');
  assert.equal(ok.body.total, 1);
  const off = meSummaryHandlers({ app: 'x', pool: fakePool(data), tables });
  const res = reply();
  off.forUser({ headers: { authorization: 'Bearer ' }, params: { userId: 'user-a' } }, res, assert.fail);
  assert.equal(res.code, 401, 'without a configured token every call is refused');
});

test('sameToken compares equal secrets of any length and refuses the rest', () => {
  assert.equal(sameToken('abc', 'abc'), true);
  assert.equal(sameToken('abc', 'abcd'), false);
  assert.equal(sameToken(undefined, 'abc'), false);
  assert.equal(sameToken('', 'abc'), false);
});

test('registerMeSummary mounts the service route only when a token is set', () => {
  const paths = (options) => {
    const mounted = [];
    registerMeSummary({ get: (path) => mounted.push(path) }, { app: 'x', pool: fakePool(data), tables, ...options });
    return mounted;
  };
  assert.deepEqual(paths({}), [ME_SUMMARY_PATH]);
  assert.deepEqual(paths({ serviceToken: 't' }), [ME_SUMMARY_PATH, SERVICE_SUMMARY_PATH]);
});
