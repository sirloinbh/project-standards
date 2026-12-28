// Tests the managed backend file templates/web-push/backend/src/standard/web-push.ts (#1315) against an in-memory fake
// of the pg pool, the web-push package and Express. Node runs the file directly by stripping the types.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSender,
  isPushServiceUrl,
  listSubscriptions,
  MAX_SUBSCRIPTIONS_PER_USER,
  parseSubscription,
  pushPayload,
  registerPushRoutes,
  removeAllSubscriptions,
  removeSubscription,
  saveSubscription,
  sendToUser,
  vapidFromEnv,
} from '../../templates/web-push/backend/src/standard/web-push.ts';
import { stopPushBeforeSignOut } from '../../templates/ui/frontend/src/push-sign-out.ts';

// A table keyed by (user, endpoint) that also applies the row-level security policy: a statement sees only the rows of
// `app.user_id`, which lasts until the end of the transaction.
function fakeDb() {
  const rows = new Map();
  const statements = [];
  return {
    rows,
    statements,
    async connect() {
      let current;
      const mine = () => [...rows.values()].filter((r) => r.user === current);
      return {
        release() {},
        async query(text, values = []) {
          statements.push({ text, values });
          if (text.startsWith('SELECT set_config')) current = values[1];
          else if (text === 'COMMIT' || text === 'ROLLBACK') current = undefined;
          else if (text.startsWith('INSERT')) {
            const [user, endpoint, p256dh, auth, limit] = values;
            const key = `${user} ${endpoint}`;
            if (user !== current) throw new Error('row-level security');
            if (!rows.has(key) && mine().length >= limit) return { rows: [] };
            rows.set(key, { user, endpoint, p256dh, auth });
            return { rows: [{ endpoint }] };
          } else if (text.startsWith('DELETE') && text.includes('IS DISTINCT FROM')) {
            const gone = mine().filter((r) => r.user === values[0] && r.endpoint !== values[1]);
            for (const r of gone) rows.delete(`${r.user} ${r.endpoint}`);
            return { rows: gone };
          } else if (text.startsWith('DELETE')) {
            if (values[0] === current) rows.delete(`${values[0]} ${values[1]}`);
          } else if (text.startsWith('SELECT')) {
            return { rows: mine().filter((r) => r.user === values[0]) };
          }
          return { rows: [] };
        },
      };
    },
  };
}
const sub = (n) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: `p${n}`, auth: `a${n}` } });

test('vapidFromEnv needs all three values', () => {
  assert.equal(vapidFromEnv({ VAPID_PUBLIC_KEY: 'a', VAPID_PRIVATE_KEY: 'b' }), undefined);
  assert.deepEqual(vapidFromEnv({ VAPID_PUBLIC_KEY: ' a ', VAPID_PRIVATE_KEY: 'b', VAPID_SUBJECT: 'mailto:x@example.com' }), {
    publicKey: 'a',
    privateKey: 'b',
    subject: 'mailto:x@example.com',
  });
});

test('createSender sets the VAPID details once and sends with a TTL and a timeout', async () => {
  const calls = [];
  const lib = {
    setVapidDetails: (...args) => calls.push(['vapid', ...args]),
    sendNotification: async (target, payload, options) => calls.push(['send', target.endpoint, payload, options]),
  };
  const send = createSender({ publicKey: 'pub', privateKey: 'priv', subject: 'mailto:x@example.com' }, lib);
  await send(sub(1), '{}');
  assert.deepEqual(calls[0], ['vapid', 'mailto:x@example.com', 'pub', 'priv']);
  assert.deepEqual(calls[1], ['send', sub(1).endpoint, '{}', { TTL: 21600, timeout: 10000 }]);
});

test('pushPayload cuts long text and keeps the url on this origin', () => {
  const payload = JSON.parse(pushPayload({ title: 't'.repeat(500), body: 'b'.repeat(500), url: 'https://evil.example.com', tag: 'x' }));
  assert.equal(payload.title.length, 100);
  assert.equal(payload.body.length, 300);
  assert.equal(payload.url, '/');
  assert.equal(JSON.parse(pushPayload({ title: 'a', body: 'b', url: '//evil.example.com' })).url, '/');
  assert.equal(JSON.parse(pushPayload({ title: 'a', body: 'b', url: '/routines' })).url, '/routines');
});

test('parseSubscription accepts a https subscription and refuses the rest', () => {
  assert.deepEqual(parseSubscription(sub(1)), sub(1));
  assert.equal(parseSubscription(null), undefined);
  assert.equal(parseSubscription({ ...sub(1), endpoint: 'https://push.example.com/1' }), undefined);
  assert.equal(parseSubscription({ ...sub(1), endpoint: 'http://push.example.com/1' }), undefined);
  assert.equal(parseSubscription({ ...sub(1), endpoint: 'not a url' }), undefined);
  assert.equal(parseSubscription({ endpoint: sub(1).endpoint }), undefined);
  assert.equal(parseSubscription({ endpoint: sub(1).endpoint, keys: { p256dh: 'x' } }), undefined);
});

test('only the hosts of the browser push services are accepted', () => {
  for (const url of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-pn1p.notify.windows.com/w/?token=x']) {
    assert.ok(isPushServiceUrl(url), url);
  }
  for (const url of ['https://10.0.0.1/x', 'https://localhost/x', 'https://fcm.googleapis.com.example.com/x', 'https://evilpush.apple.com/x', 'https://fcm.googleapis.com:8443/x', 'https://a:b@fcm.googleapis.com/x', 'http://fcm.googleapis.com/x']) {
    assert.ok(!isPushServiceUrl(url), url);
  }
});

test('save, list and remove keep one row per user and endpoint, and name the user in every statement', async () => {
  const db = fakeDb();
  await saveSubscription(db, 'a', sub(1));
  await saveSubscription(db, 'a', sub(1));
  await saveSubscription(db, 'a', sub(2));
  assert.equal((await listSubscriptions(db, 'a')).length, 2);
  await removeSubscription(db, 'a', sub(1).endpoint);
  assert.deepEqual(await listSubscriptions(db, 'a'), [sub(2)]);
  // Row-level security is skipped by some database roles, so the query itself must filter too.
  for (const { text } of db.statements.filter((s) => /push_subscriptions/.test(s.text))) assert.match(text, /user_id/);
  await assert.rejects(listSubscriptions(db, ''), /user id/);
});

test('a user cannot subscribe more devices than the cap, but a known one refreshes', async () => {
  const db = fakeDb();
  for (let n = 0; n < MAX_SUBSCRIPTIONS_PER_USER; n += 1) assert.equal(await saveSubscription(db, 'a', sub(n)), true);
  assert.equal(await saveSubscription(db, 'a', sub(999)), false);
  assert.equal(await saveSubscription(db, 'a', sub(0)), true);
  assert.equal(await saveSubscription(db, 'b', sub(999)), true);
});

test('sendToUser removes a gone subscription, counts a failure, and survives a stuck device', async () => {
  const db = fakeDb();
  for (const n of [1, 2, 3, 4]) await saveSubscription(db, 'a', sub(n));
  await saveSubscription(db, 'b', sub(9));
  const lines = [];
  const asked = [];
  const send = async (target) => {
    asked.push(target.endpoint);
    if (target.endpoint.endsWith('/2')) throw Object.assign(new Error('gone'), { statusCode: 410 });
    if (target.endpoint.endsWith('/3')) throw new Error('boom');
    if (target.endpoint.endsWith('/4')) return new Promise(() => {});
  };
  const result = await sendToUser(db, 'a', send, { title: 'a', body: 'b' }, { timeoutMs: 20, log: (l) => lines.push(l) });
  assert.deepEqual(result, { sent: 1, removed: 1, failed: 2 });
  assert.ok(!asked.includes(sub(9).endpoint), "another user's device gets nothing");
  assert.equal((await listSubscriptions(db, 'a')).length, 3);
  assert.equal(lines.length, 2);
});

function fakeApp() {
  const routes = new Map();
  const add = (method) => (path, handler) => routes.set(`${method} ${path}`, handler);
  return {
    routes,
    get: add('GET'),
    put: add('PUT'),
    delete: add('DELETE'),
    post: add('POST'),
    async call(key, req = {}) {
      const out = { status: 200, body: undefined };
      const res = {
        status(code) { out.status = code; return res; },
        json(body) { out.body = body; return res; },
      };
      await routes.get(key)(req, res, (error) => { throw error; });
      return out;
    },
  };
}

test('routes: each user subscribes, tests and removes only their own devices', async () => {
  const db = fakeDb();
  const app = fakeApp();
  const sent = [];
  registerPushRoutes(app, { db, vapid: { publicKey: 'pub', privateKey: 'priv', subject: 'mailto:x@example.com' }, send: async (t) => sent.push(t.endpoint) });
  const a = { user: { id: 'a' } };
  const b = { user: { id: 'b' } };
  assert.deepEqual((await app.call('GET /api/push/config')).body, { enabled: true, publicKey: 'pub' });
  assert.equal((await app.call('PUT /api/push/subscription', { ...a, body: { endpoint: 'x' } })).status, 400);
  assert.equal((await app.call('PUT /api/push/subscription', { ...a, body: { ...sub(1), endpoint: 'https://internal.example/x' } })).status, 400);
  assert.equal((await app.call('PUT /api/push/subscription', { ...a, body: sub(1) })).status, 200);
  assert.deepEqual((await app.call('POST /api/push/test', b)).body, { sent: 0, removed: 0, failed: 0 });
  assert.deepEqual(sent, []);
  assert.equal((await app.call('DELETE /api/push/subscription', { ...b, body: { endpoint: sub(1).endpoint } })).status, 200);
  assert.deepEqual((await app.call('POST /api/push/test', a)).body, { sent: 1, removed: 0, failed: 0 });
  assert.deepEqual(sent, [sub(1).endpoint]);
  assert.equal((await app.call('DELETE /api/push/subscription', { ...a, body: {} })).status, 400);
  assert.equal((await app.call('DELETE /api/push/subscription', { ...a, body: { endpoint: sub(1).endpoint } })).status, 200);
  assert.equal(db.rows.size, 0);
  for (const key of ['PUT /api/push/subscription', 'DELETE /api/push/subscription', 'POST /api/push/test']) {
    assert.equal((await app.call(key, { body: sub(1) })).status, 401, key);
  }
});

test('routes: without VAPID keys push is off', async () => {
  const app = fakeApp();
  registerPushRoutes(app, { db: fakeDb(), vapid: undefined });
  assert.deepEqual((await app.call('GET /api/push/config')).body, { enabled: false, publicKey: null });
  assert.equal((await app.call('PUT /api/push/subscription', { body: sub(1) })).status, 503);
  assert.equal((await app.call('POST /api/push/test')).status, 503);
});

const routesOf = (db) => {
  const routes = {};
  const add = (method) => (path, handler) => {
    routes[`${method} ${path}`] = handler;
  };
  registerPushRoutes({ get: add('GET'), put: add('PUT'), delete: add('DELETE'), post: add('POST') }, { db, vapid: { publicKey: 'p', privateKey: 'k', subject: 'mailto:x@example.com' } });
  return async (route, user, body) => {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
    await routes[route]({ user: user ? { id: user } : undefined, body }, res, (error) => { throw error; });
    return res;
  };
};

test('one call removes every device of the caller, or all but the one in hand (#1832)', async () => {
  const db = fakeDb();
  for (const [user, n] of [['u1', 1], ['u1', 2], ['u1', 3], ['u2', 4]]) await saveSubscription(db, user, sub(n));
  const call = routesOf(db);
  assert.equal((await call('DELETE /api/push/subscriptions', undefined, {})).code, 401);
  assert.equal((await call('DELETE /api/push/subscriptions', 'u1', { except: 5 })).code, 400);
  assert.deepEqual((await call('DELETE /api/push/subscriptions', 'u1', { except: sub(2).endpoint })).body, { removed: 2 });
  assert.deepEqual(await listSubscriptions(db, 'u1'), [sub(2)]);
  assert.equal(await removeAllSubscriptions(db, 'u1'), 1);
  assert.deepEqual(await listSubscriptions(db, 'u1'), []);
  assert.deepEqual(await listSubscriptions(db, 'u2'), [sub(4)]);
});

const withBrowser = async (subscription, fetchImpl, run) => {
  const before = { navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), fetch: globalThis.fetch };
  const serviceWorker = { getRegistration: async () => ({ pushManager: { getSubscription: async () => subscription } }) };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { serviceWorker } });
  globalThis.fetch = fetchImpl;
  try {
    await run();
  } finally {
    Object.defineProperty(globalThis, 'navigator', before.navigator);
    globalThis.fetch = before.fetch;
  }
};

test("signing out removes this device's row and unsubscribes it (#1832)", async () => {
  const db = fakeDb();
  await saveSubscription(db, 'u1', sub(1));
  await saveSubscription(db, 'u1', sub(2));
  const call = routesOf(db);
  let unsubscribed = false;
  const subscription = { endpoint: sub(1).endpoint, unsubscribe: async () => { unsubscribed = true; } };
  const server = async (url, init) => call(`${init.method} ${url}`, 'u1', JSON.parse(init.body));
  await withBrowser(subscription, server, () => stopPushBeforeSignOut());
  assert.equal(unsubscribed, true);
  assert.deepEqual(await listSubscriptions(db, 'u1'), [sub(2)]);
});

test('a server that does not answer, or a failing browser, does not block the sign-out (#1832)', async () => {
  const subscription = { endpoint: sub(1).endpoint, unsubscribe: async () => true };
  await withBrowser(subscription, () => new Promise(() => {}), () => stopPushBeforeSignOut(20));
  await withBrowser({ endpoint: 'x', unsubscribe: async () => { throw new Error('no'); } }, async () => { throw new Error('offline'); }, () => stopPushBeforeSignOut(20));
  await withBrowser(null, async () => assert.fail('no request without a subscription'), () => stopPushBeforeSignOut(20));
});
