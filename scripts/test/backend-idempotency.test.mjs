// Tests the managed backend file templates/idempotency/backend/src/standard/idempotency.ts (#1466) against an in-memory
// fake of the pg pool and of Express's request and response. Node runs the file directly by stripping the types.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import {
  DEFAULT_TTL_SECONDS,
  IDEMPOTENCY_SQL,
  idempotent,
  KEY_MESSAGE,
  MISMATCH_MESSAGE,
  purgeExpiredKeys,
  schedulePurge,
  RUNNING_MESSAGE,
  STALE_CLAIM_SECONDS,
} from '../../templates/idempotency/backend/src/standard/idempotency.ts';

/** The table as a Map, with a clock a test can move. The four statements are told apart by their first word. */
function fakeDb() {
  const rows = new Map();
  const db = {
    rows,
    now: 1_000_000,
    failOn: undefined,
    async query(text, values = []) {
      if (db.failOn && text.startsWith(db.failOn)) throw new Error('db down');
      const id = values.slice(0, 3).join('|');
      if (text.startsWith('INSERT')) {
        const [, , , hash, ttl, stale] = values;
        const old = rows.get(id);
        const takeOver = old && (old.expires < db.now || (old.status === null && old.created < db.now - stale * 1000));
        if (old && !takeOver) return { rows: [] };
        rows.set(id, { request_hash: hash, status: null, body: null, created: db.now, expires: db.now + ttl * 1000 });
        return { rows: [{ key: values[2] }] };
      }
      if (text.startsWith('SELECT')) return { rows: rows.has(id) ? [rows.get(id)] : [] };
      if (text.startsWith('UPDATE')) {
        Object.assign(rows.get(id), { status: values[3], body: values[4] === null ? null : JSON.parse(values[4]) });
        return { rows: [] };
      }
      if (text.startsWith('DELETE FROM idempotency_keys WHERE user_id')) rows.delete(id);
      else if (text.startsWith('DELETE')) for (const [k, v] of rows) if (v.expires < db.now) rows.delete(k);
      return { rows: [] };
    },
  };
  return db;
}

/** A request and a response that record what the middleware does; `finish` runs after the handler has answered. */
function exchange({ method = 'POST', url = '/api/entries?x=1', key, body = { amount: 10 }, user = { id: 'u1' } }) {
  const headers = key === undefined ? {} : { 'idempotency-key': key };
  const req = { method, originalUrl: url, body, user, get: (name) => headers[name.toLowerCase()] };
  const res = new EventEmitter();
  Object.assign(res, {
    statusCode: 200,
    headers: {},
    ended: false,
    closed: false,
    writableFinished: false,
    sent: undefined,
    status(code) {
      res.statusCode = code;
      return res;
    },
    setHeader(name, value) {
      res.headers[name] = value;
    },
    json(body) {
      res.sent = body;
      res.end();
      return res;
    },
    end() {
      res.ended = true;
      if (res.closed) return res; // Node sends no 'finish' once the connection is gone.
      res.writableFinished = true;
      res.emit('finish');
      return res;
    },
  });
  return { req, res };
}

/** Runs the middleware, and the handler (`answer`) when it calls next; resolves when the exchange is over. */
async function run(middleware, input, answer = (res) => res.status(201).json({ id: 7 })) {
  const { req, res } = exchange(input);
  let nextCalled = false;
  let nextError;
  await middleware(req, res, (cause) => {
    nextCalled = true;
    nextError = cause;
    if (!cause) answer(res);
  });
  // The stored answer is written before the body is sent: give that promise chain time to finish.
  await new Promise((resolve) => setImmediate(resolve));
  return { res, nextCalled, nextError };
}

const KEY = 'a1b2c3d4-0000-4000-8000-000000000001';

test('the table SQL is safe to run twice and has an expiry index', () => {
  assert.match(IDEMPOTENCY_SQL, /CREATE TABLE IF NOT EXISTS idempotency_keys/);
  assert.match(IDEMPOTENCY_SQL, /PRIMARY KEY \(user_id, scope, key\)/);
  assert.match(IDEMPOTENCY_SQL, /CREATE INDEX IF NOT EXISTS idempotency_keys_expires_idx/);
});

test('a request without the header, or with another method, passes through untouched', async () => {
  const db = fakeDb();
  const middleware = idempotent(db);
  assert.equal((await run(middleware, {})).nextCalled, true);
  assert.equal((await run(middleware, { method: 'PUT', key: KEY })).nextCalled, true);
  assert.equal(db.rows.size, 0);
});

test('required refuses a guarded request without a key, and a malformed key is refused either way', async () => {
  const db = fakeDb();
  const required = await run(idempotent(db, { required: true }), {});
  assert.equal(required.res.statusCode, 400);
  assert.equal(required.nextCalled, false);
  for (const key of ['short', 'has space in it', 'x'.repeat(129), 'bad/slash/key']) {
    const out = await run(idempotent(db), { key });
    assert.equal(out.res.statusCode, 400);
    assert.deepEqual(out.res.sent, { error: KEY_MESSAGE });
  }
});

test('the first request runs; a repeat gets the stored answer and the handler does not run again', async () => {
  const db = fakeDb();
  const middleware = idempotent(db);
  const first = await run(middleware, { key: KEY });
  assert.equal(first.nextCalled, true);
  assert.equal(first.res.statusCode, 201);
  assert.deepEqual(first.res.sent, { id: 7 });
  assert.equal([...db.rows.values()][0].status, 201);

  const again = await run(middleware, { key: KEY });
  assert.equal(again.nextCalled, false);
  assert.equal(again.res.statusCode, 201);
  assert.deepEqual(again.res.sent, { id: 7 });
  assert.equal(again.res.headers['Idempotent-Replay'], 'true');
});

test('the query string does not change the route, but another route or another user is a different key', async () => {
  const db = fakeDb();
  const middleware = idempotent(db);
  await run(middleware, { key: KEY, url: '/api/entries?x=1' });
  assert.equal((await run(middleware, { key: KEY, url: '/api/entries?x=2' })).nextCalled, false);
  assert.equal((await run(middleware, { key: KEY, url: '/api/trades' })).nextCalled, true);
  assert.equal((await run(middleware, { key: KEY, user: { id: 'u2' } })).nextCalled, true);
  assert.equal(db.rows.size, 3);
});

test('the same key with another body is refused with 422 and the handler does not run', async () => {
  const db = fakeDb();
  const middleware = idempotent(db);
  await run(middleware, { key: KEY, body: { amount: 10 } });
  const out = await run(middleware, { key: KEY, body: { amount: 99 } });
  assert.equal(out.nextCalled, false);
  assert.equal(out.res.statusCode, 422);
  assert.deepEqual(out.res.sent, { error: MISMATCH_MESSAGE });
});

test('a repeat while the first request still runs gets 409, and a crashed first request can be claimed again', async () => {
  const db = fakeDb();
  const middleware = idempotent(db);
  // The first request has claimed the key but never answers (its handler is still running).
  const { req, res } = exchange({ key: KEY });
  await middleware(req, res, () => undefined);
  const repeat = await run(middleware, { key: KEY });
  assert.equal(repeat.nextCalled, false);
  assert.equal(repeat.res.statusCode, 409);
  assert.deepEqual(repeat.res.sent, { error: RUNNING_MESSAGE });
  assert.equal(repeat.res.headers['Retry-After'], '1');

  db.now += (STALE_CLAIM_SECONDS + 1) * 1000;
  const retry = await run(middleware, { key: KEY });
  assert.equal(retry.nextCalled, true);
  assert.equal(retry.res.statusCode, 201);
});

test('an answer that is not 2xx is not kept, so the request can be fixed and sent again with the same key', async () => {
  const db = fakeDb();
  const middleware = idempotent(db);
  const bad = await run(middleware, { key: KEY }, (res) => res.status(400).json({ error: 'amount is required' }));
  assert.equal(bad.res.statusCode, 400);
  assert.equal(db.rows.size, 0);
  const good = await run(middleware, { key: KEY, body: { amount: 5 } });
  assert.equal(good.res.statusCode, 201);
  assert.equal(db.rows.size, 1);
});

test('an answer without a JSON body (204) is stored and replayed without a body', async () => {
  const db = fakeDb();
  const middleware = idempotent(db);
  await run(middleware, { key: KEY }, (res) => res.status(204).end());
  const again = await run(middleware, { key: KEY });
  assert.equal(again.nextCalled, false);
  assert.equal(again.res.statusCode, 204);
  assert.equal(again.res.sent, undefined);
  assert.equal(again.res.ended, true);
});

/** A first request whose client disconnects while the handler still runs; `res` is the handler's to answer later. */
async function disconnected(middleware) {
  const { req, res } = exchange({ key: KEY });
  await middleware(req, res, () => undefined);
  res.closed = true;
  res.emit('close');
  await new Promise((resolve) => setImmediate(resolve));
  return res;
}

test('a disconnect keeps the key claimed: a retry gets 409, then the answer the handler gave after it (#1775)', async () => {
  const middleware = idempotent(fakeDb());
  const res = await disconnected(middleware);
  const early = await run(middleware, { key: KEY });
  assert.equal(early.nextCalled, false);
  assert.equal(early.res.statusCode, 409);
  assert.equal(early.res.headers['Retry-After'], '1');

  res.status(201).json({ id: 7 });
  await new Promise((resolve) => setImmediate(resolve));
  const late = await run(middleware, { key: KEY });
  assert.equal(late.nextCalled, false);
  assert.equal(late.res.statusCode, 201);
  assert.deepEqual(late.res.sent, { id: 7 });
  assert.equal(late.res.headers['Idempotent-Replay'], 'true');
});

test('after a disconnect a plain end is stored too, and an error gives the key back (#1775)', async () => {
  const middleware = idempotent(fakeDb());
  (await disconnected(middleware)).status(204).end();
  const again = await run(middleware, { key: KEY });
  assert.equal(again.nextCalled, false);
  assert.equal(again.res.statusCode, 204);

  const db = fakeDb();
  const failing = idempotent(db);
  (await disconnected(failing)).status(500).json({ error: 'failed' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(db.rows.size, 0);
});

test('an answer that cannot be stored is logged, and the client still gets it (#1775)', async (t) => {
  const warn = t.mock.method(console, 'warn', () => undefined);
  const db = fakeDb();
  db.failOn = 'UPDATE';
  const out = await run(idempotent(db), { key: KEY });
  assert.deepEqual(out.res.sent, { id: 7 });
  assert.deepEqual(warn.mock.calls.map((c) => c.arguments), [['idempotency_keys store failed', 'db down']]);
});

test('an expired answer is claimed again, and purgeExpiredKeys deletes it', async () => {
  const db = fakeDb();
  const middleware = idempotent(db, { ttlSeconds: 60 });
  await run(middleware, { key: KEY });
  db.now += 61_000;
  const again = await run(middleware, { key: KEY });
  assert.equal(again.nextCalled, true);
  db.now += 61_000;
  await purgeExpiredKeys(db);
  assert.equal(db.rows.size, 0);
  assert.equal(DEFAULT_TTL_SECONDS, 86_400);
});

test('schedulePurge deletes expired rows at start and on every tick, reports a failure, and stops', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const db = fakeDb();
  const middleware = idempotent(db, { ttlSeconds: 60 });
  await run(middleware, { key: KEY });
  db.now += 61_000;
  const errors = [];
  const stop = schedulePurge(db, { everyMs: 1000, onError: (error) => errors.push(error) });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(db.rows.size, 0, 'the first purge runs at start');
  await run(middleware, { key: 'b'.repeat(16) });
  db.now += 61_000;
  t.mock.timers.tick(1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(db.rows.size, 0, 'the next purge runs on the timer');
  db.failOn = 'DELETE';
  t.mock.timers.tick(1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(errors.length, 1);
  stop();
  db.failOn = undefined;
  t.mock.timers.tick(5000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(errors.length, 1, 'a stopped timer runs nothing');
});

test('a database failure goes to next(error) and the handler does not run', async () => {
  const db = fakeDb();
  db.failOn = 'INSERT';
  const out = await run(idempotent(db), { key: KEY });
  assert.equal(out.nextError?.message, 'db down');
  assert.equal(out.res.ended, false);
});

test('features.idempotency delivers the middleware to an app, and an app without it does not get it', async () => {
  const { default: path } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { loadAll } = await import('../lib/registry.mjs');
  const { planTarget } = await import('../lib/sync-plan.mjs');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const { data } = loadAll(root);
  const pathsOf = (set) =>
    planTarget({ root, data: set, target: set.sync.targets.find((t) => t.project === 'plan-routine'), centralSha: 'a'.repeat(40) }).files.map((f) => f.path);
  const withFlag = (value) => {
    const set = structuredClone(data);
    set.projects.projects.find((p) => p.name === 'plan-routine').features.idempotency = value;
    return set;
  };
  assert.ok(!pathsOf(withFlag(false)).includes('backend/src/standard/idempotency.ts'));
  assert.ok(pathsOf(withFlag(true)).includes('backend/src/standard/idempotency.ts'));
});
