// Tests the managed file templates/web-push/frontend/src/lib/web-push.ts (#1833) with a fake browser and server. The kit's
// real lib/api.ts is used, from the pinned design-system release.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadAll } from '../lib/registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { data } = loadAll(root);
const kitLib = pathToFileURL(path.join(data.designSystemRelease.dir, 'delivery/ui/frontend/src/lib/')).href;
// The templates import without a file extension, as the bundler resolves it.
// This repository has no packages, and the kit's request counter imports one React hook that these tests never call.
const REACT = 'data:text/javascript,export const useSyncExternalStore = () => {};';
registerHooks({
  resolve: (specifier, context, next) => specifier === 'react' ? { url: REACT, shortCircuit: true } : (/^\.\/[a-z-]+$/.test(specifier) && /web-push|\/lib\//.test(context.parentURL ?? '') ? next(new URL(`${specifier}.ts`, kitLib).href, context) : next(specifier, context)),
});
const { disablePush, enablePush, pushSubscribed, sendTestPush } = await import('../../templates/web-push/frontend/src/lib/web-push.ts');
const { onUnauthorized } = await import(new URL('api.ts', kitLib).href);

/** A browser and a server. `put` answers PUT /api/push/subscription; `subscribed` starts with a browser subscription. */
function world(t, { put = () => [200, { ok: true }], subscribed = false } = {}) {
  const calls = [];
  const state = { current: null, unsubscribed: 0 };
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/x',
    toJSON: () => ({ endpoint: subscription.endpoint, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: async () => {
      state.current = null;
      state.unsubscribed += 1;
      return true;
    },
  };
  if (subscribed) state.current = subscription;
  const pushManager = { getSubscription: async () => state.current, subscribe: async () => (state.current = subscription) };
  const values = {
    navigator: { serviceWorker: { ready: Promise.resolve({ pushManager }) } },
    window: { PushManager: class {}, Notification: class {} },
    Notification: { requestPermission: async () => 'granted' },
    fetch: async (url, init) => {
      calls.push(`${init.method} ${url}`);
      const [status, body] = init.method === 'PUT' ? put() : url.endsWith('/test') ? [200, { sent: 0, removed: 1, failed: 2 }] : [200, { ok: true }];
      return new Response(JSON.stringify(body), { status });
    },
  };
  for (const [name, value] of Object.entries(values)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => (before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]));
  }
  return { calls, state };
}
const failed = () => [500, { error: 'The server had a problem' }];

test('a new subscription that the server does not store is undone', async (t) => {
  const { state } = world(t, { put: failed });
  await assert.rejects(enablePush('AAAA'), /The server had a problem/);
  assert.equal(state.current, null);
  assert.equal(state.unsubscribed, 1);
});

test('a subscription that was there before stays when the server cannot be reached', async (t) => {
  const { state } = world(t, { put: failed, subscribed: true });
  await assert.rejects(enablePush('AAAA'));
  assert.notEqual(state.current, null);
});

test('enable and disable keep the browser and the server together', async (t) => {
  const { calls, state } = world(t);
  assert.equal(await enablePush('AAAA'), true);
  assert.notEqual(state.current, null);
  await disablePush();
  assert.equal(state.current, null);
  assert.deepEqual(calls, ['PUT /api/push/subscription', 'DELETE /api/push/subscription']);
});

test('loading the state sends an existing subscription again, and nothing without one', async (t) => {
  const known = world(t, { subscribed: true });
  assert.equal(await pushSubscribed(), true);
  assert.deepEqual(known.calls, ['PUT /api/push/subscription']);
  const none = world(t);
  assert.equal(await pushSubscribed(), false);
  assert.deepEqual(none.calls, []);
});

test('a device the server refuses is not shown as subscribed; another failure is an error', async (t) => {
  world(t, { subscribed: true, put: () => [400, { error: 'At most 20 devices can be subscribed' }] });
  assert.equal(await pushSubscribed(), false);
  world(t, { subscribed: true, put: failed });
  await assert.rejects(pushSubscribed(), /The server had a problem/);
});

test('the test call returns its counts, and an ended session reaches the sign-in gate', async (t) => {
  world(t, { subscribed: true, put: () => [401, { error: 'Sign in required' }] });
  assert.deepEqual(await sendTestPush(), { sent: 0, removed: 1, failed: 2 });
  let gate = 0;
  t.after(onUnauthorized(() => (gate += 1)));
  await assert.rejects(pushSubscribed(), /Sign in required/);
  assert.equal(gate, 1);
});
