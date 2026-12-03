// Tests the managed backend file templates/web-push/backend/src/standard/web-push.ts (#1315) against an in-memory fake
// of the pg pool, the web-push package and Express. Node runs the file directly by stripping the types.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSender,
  listSubscriptions,
  parseSubscription,
  pushPayload,
  registerPushRoutes,
  removeSubscription,
  saveSubscription,
  sendToAll,
  vapidFromEnv,
} from '../../templates/web-push/backend/src/standard/web-push.ts';

function fakeDb() {
  const rows = new Map();
  return {
    rows,
    async query(text, values = []) {
      if (text.startsWith('INSERT')) rows.set(values[0], { endpoint: values[0], p256dh: values[1], auth: values[2] });
      else if (text.startsWith('DELETE')) rows.delete(values[0]);
      else if (text.startsWith('SELECT')) return { rows: [...rows.values()] };
      return { rows: [] };
    },
  };
}
const sub = (n) => ({ endpoint: `https://push.example.com/${n}`, keys: { p256dh: `p${n}`, auth: `a${n}` } });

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
  assert.deepEqual(calls[1], ['send', 'https://push.example.com/1', '{}', { TTL: 21600, timeout: 10000 }]);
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
  assert.equal(parseSubscription({ ...sub(1), endpoint: 'http://push.example.com/1' }), undefined);
  assert.equal(parseSubscription({ ...sub(1), endpoint: 'not a url' }), undefined);
  assert.equal(parseSubscription({ endpoint: sub(1).endpoint }), undefined);
  assert.equal(parseSubscription({ endpoint: sub(1).endpoint, keys: { p256dh: 'x' } }), undefined);
});

test('save, list and remove keep one row per endpoint', async () => {
  const db = fakeDb();
  await saveSubscription(db, sub(1));
  await saveSubscription(db, sub(1));
  await saveSubscription(db, sub(2));
  assert.equal((await listSubscriptions(db)).length, 2);
  await removeSubscription(db, sub(1).endpoint);
  assert.deepEqual(await listSubscriptions(db), [sub(2)]);
});

test('sendToAll removes a gone subscription, counts a failure, and survives a stuck device', async () => {
  const db = fakeDb();
  for (const n of [1, 2, 3, 4]) await saveSubscription(db, sub(n));
  const lines = [];
  const send = async (target) => {
    if (target.endpoint.endsWith('/2')) throw Object.assign(new Error('gone'), { statusCode: 410 });
    if (target.endpoint.endsWith('/3')) throw new Error('boom https://push.example.com/3');
    if (target.endpoint.endsWith('/4')) return new Promise(() => {});
  };
  const result = await sendToAll(db, send, { title: 'a', body: 'b' }, { timeoutMs: 20, log: (l) => lines.push(l) });
  assert.deepEqual(result, { sent: 1, removed: 1, failed: 2 });
  assert.equal((await listSubscriptions(db)).length, 3);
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

test('routes: config, subscribe, unsubscribe and test', async () => {
  const db = fakeDb();
  const app = fakeApp();
  const sent = [];
  registerPushRoutes(app, { db, vapid: { publicKey: 'pub', privateKey: 'priv', subject: 'mailto:x@example.com' }, send: async (t) => sent.push(t.endpoint) });
  assert.deepEqual((await app.call('GET /api/push/config')).body, { enabled: true, publicKey: 'pub' });
  assert.equal((await app.call('PUT /api/push/subscription', { body: { endpoint: 'x' } })).status, 400);
  assert.equal((await app.call('PUT /api/push/subscription', { body: sub(1) })).status, 200);
  assert.deepEqual((await app.call('POST /api/push/test')).body, { sent: 1, removed: 0, failed: 0 });
  assert.deepEqual(sent, [sub(1).endpoint]);
  assert.equal((await app.call('DELETE /api/push/subscription', { body: {} })).status, 400);
  assert.equal((await app.call('DELETE /api/push/subscription', { body: { endpoint: sub(1).endpoint } })).status, 200);
  assert.equal((await listSubscriptions(db)).length, 0);
});

test('routes: without VAPID keys push is off', async () => {
  const app = fakeApp();
  registerPushRoutes(app, { db: fakeDb(), vapid: undefined });
  assert.deepEqual((await app.call('GET /api/push/config')).body, { enabled: false, publicKey: null });
  assert.equal((await app.call('PUT /api/push/subscription', { body: sub(1) })).status, 503);
  assert.equal((await app.call('POST /api/push/test')).status, 503);
});
