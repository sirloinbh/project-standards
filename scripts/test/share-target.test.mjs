// Tests the share sheet (#1318): the manifest's share_target and the sw.js receiver behind features.shareTarget (no change when it
// is off), the managed page file templates/share-target/frontend/src/lib/share-target.ts (Node strips the types), and file delivery.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { loadAll } from '../lib/registry.mjs';
import { planTarget } from '../lib/sync-plan.mjs';
import { MAX_SHARED_LENGTH, readShare, readSharedContent, takeShare } from '../../templates/share-target/frontend/src/lib/share-target.ts';

const root = path.join(import.meta.dirname, '..', '..');
const { data } = loadAll(root);
const filesOf = (flag) => {
  const set = structuredClone(data);
  const features = set.projects.projects.find((p) => p.name === 'money-ledger').features;
  if (flag === undefined) delete features.shareTarget;
  else features.shareTarget = flag;
  return planTarget({ root, data: set, target: set.sync.targets.find((t) => t.project === 'money-ledger'), centralSha: 'a'.repeat(40) }).files;
};
const fileOf = (flag, name) => filesOf(flag).find((f) => f.path === name)?.content;
const manifestOf = (flag) => JSON.parse(fileOf(flag, 'frontend/public/manifest.webmanifest'));

/** A small in-memory IndexedDB: enough for open, one store with a key path, getAll, get, put, delete and transaction completion. */
function fakeIdb() {
  const stores = new Map();
  const later = (fn) => setTimeout(fn, 0);
  const requestIn = (tx, run) => {
    const request = {};
    tx.pending += 1;
    later(() => {
      try {
        request.result = run();
        request.onsuccess?.({ target: request });
      } catch (error) {
        request.error = error;
        request.onerror?.();
      }
      tx.pending -= 1;
      if (tx.pending === 0) later(() => tx.oncomplete?.());
    });
    return request;
  };
  const db = {
    close() {},
    createObjectStore(name, { keyPath }) {
      stores.set(name, { keyPath, rows: new Map() });
    },
    transaction(name) {
      const store = stores.get(name);
      const tx = { pending: 0 };
      const api = {
        getAll: () => requestIn(tx, () => [...store.rows.values()]),
        get: (key) => requestIn(tx, () => store.rows.get(key)),
        put: (value) => requestIn(tx, () => void store.rows.set(value[store.keyPath], value)),
        delete: (key) => requestIn(tx, () => void store.rows.delete(key)),
      };
      tx.objectStore = () => api;
      return tx;
    },
  };
  return {
    stores,
    open() {
      const request = { result: db };
      later(() => {
        if (stores.size === 0) request.onupgradeneeded?.();
        request.onsuccess?.({ target: request });
      });
      return request;
    },
  };
}

/** Runs the rendered sw.js and returns its listeners. */
function loadWorker(source, indexedDB = fakeIdb()) {
  const listeners = {};
  const self = {
    location: { origin: 'https://app.example' },
    crypto,
    registration: {},
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
  };
  vm.runInNewContext(source, { self, caches: {}, URL, Response, fetch: async () => {}, indexedDB, Date });
  const send = async (request) => {
    let answer;
    const event = { request, respondWith: (p) => (answer = p) };
    for (const fn of listeners.fetch) fn(event);
    return answer === undefined ? undefined : await answer;
  };
  return { listeners, indexedDB, send };
}

const post = (form, headers = {}, url = 'https://app.example/share') => new Request(url, { method: 'POST', body: form, headers });
const image = (name, type, size) => new File([new Uint8Array(size).fill(1)], name, { type });

test('the manifest has no share_target unless features.shareTarget is on, and stays valid JSON either way', () => {
  assert.equal(manifestOf(undefined).share_target, undefined);
  assert.equal(manifestOf(false).share_target, undefined);
  const target = manifestOf(true).share_target;
  assert.equal(target.action, '/share');
  assert.equal(target.method, 'POST');
  assert.equal(target.enctype, 'multipart/form-data');
  assert.deepEqual(Object.keys(target.params), ['title', 'text', 'url', 'files']);
  assert.ok(target.params.files[0].accept.every((type) => type.startsWith('image/') && type !== 'image/svg+xml'));
  assert.ok(manifestOf(true).icons.length > 0);
});

test('sw.js is unchanged for an app with the flag off, and the receiver is added only with the flag on', () => {
  const template = fs.readFileSync(path.join(root, 'templates/app/frontend/public/sw.js.tmpl'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(template.endsWith('\n{{sw.shareTarget}}'));
  const base = template.replace('{{sw.shareTarget}}', '');
  for (const flag of [undefined, false]) {
    const sw = fileOf(flag, 'frontend/public/sw.js');
    assert.ok(sw.includes(base), 'the whole base worker is there');
    assert.doesNotMatch(sw, /share|indexedDB/i);
    assert.equal(loadWorker(sw).listeners.fetch.length, 1);
  }
  const on = fileOf(true, 'frontend/public/sw.js');
  assert.ok(on.includes(base));
  assert.match(on, /SHARE_TYPES/);
  assert.equal(loadWorker(on).listeners.fetch.length, 2);
});

test('features.shareTarget delivers the page file to an app, and an app without it does not get it', () => {
  const file = 'frontend/src/lib/share-target.ts';
  assert.ok(!filesOf(false).some((f) => f.path === file));
  assert.ok(filesOf(true).some((f) => f.path === file));
});

test('the worker keeps a shared text and its images, then redirects to /share?id=', async () => {
  const worker = loadWorker(fileOf(true, 'frontend/public/sw.js'));
  const form = new FormData();
  form.set('title', ' Receipt ');
  form.set('text', 'Lunch   kimchi stew\n9000 won');
  form.set('url', 'https://example.com/r/1');
  form.append('files', image('a.jpg', 'image/jpeg', 100));
  form.append('files', image('b.png', 'image/png', 200));
  const response = await worker.send(post(form));
  assert.equal(response.status, 303);
  const location = new URL(response.headers.get('location'));
  assert.equal(location.pathname, '/share');
  const id = location.searchParams.get('id');
  const record = worker.indexedDB.stores.get('shares').rows.get(id);
  assert.equal(record.title, 'Receipt');
  assert.equal(record.text, 'Lunch kimchi stew 9000 won');
  assert.equal(record.files.length, 2);
  assert.equal(record.skipped, 0);

  const shared = await takeShare(id, worker.indexedDB);
  assert.equal(shared.combined, 'Receipt Lunch kimchi stew 9000 won https://example.com/r/1');
  assert.deepEqual(shared.files.map((f) => [f.name, f.type, f.blob.size]), [['a.jpg', 'image/jpeg', 100], ['b.png', 'image/png', 200]]);
  assert.equal(await takeShare(id, worker.indexedDB), null, 'a share is read once');
  assert.equal(await readShare(`?id=${id}`, worker.indexedDB), null);
});

test('the worker drops files that are not allowed: other types, SVG, over 5 MB, and more than 3', async () => {
  const worker = loadWorker(fileOf(true, 'frontend/public/sw.js'));
  const form = new FormData();
  form.append('files', image('x.svg', 'image/svg+xml', 10));
  form.append('files', image('x.pdf', 'application/pdf', 10));
  form.append('files', image('big.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1));
  form.append('files', image('empty.jpg', 'image/jpeg', 0));
  for (const n of [1, 2, 3, 4]) form.append('files', image(`ok${n}.webp`, 'image/webp', 10));
  const response = await worker.send(post(form));
  const record = [...worker.indexedDB.stores.get('shares').rows.values()][0];
  assert.match(response.headers.get('location'), /\?id=/);
  assert.deepEqual(record.files.map((f) => f.name), ['ok1.webp', 'ok2.webp', 'ok3.webp']);
  assert.equal(record.skipped, 5);
});

test('the worker answers only a same-origin POST to /share, refuses a huge request, and deletes old shares', async () => {
  const worker = loadWorker(fileOf(true, 'frontend/public/sw.js'));
  const form = () => {
    const f = new FormData();
    f.set('text', 'hi');
    return f;
  };
  assert.equal(await worker.send(new Request('https://app.example/share')), undefined);
  assert.equal(await worker.send(post(form(), {}, 'https://app.example/api/share')), undefined);
  assert.equal(await worker.send(post(form(), {}, 'https://other.example/share')), undefined);
  const huge = await worker.send(post(form(), { 'content-length': String(40 * 1024 * 1024) }));
  assert.equal(new URL(huge.headers.get('location')).search, '?failed=1');
  assert.equal(worker.indexedDB.stores.size, 0, 'nothing is stored for a refused request');

  const first = await worker.send(post(form()));
  const oldId = new URL(first.headers.get('location')).searchParams.get('id');
  worker.indexedDB.stores.get('shares').rows.get(oldId).createdAt = Date.now() - 2 * 60 * 60 * 1000;
  await worker.send(post(form()));
  assert.equal(worker.indexedDB.stores.get('shares').rows.has(oldId), false);
  assert.equal(worker.indexedDB.stores.get('shares').rows.size, 1);
});

test('readShare handles a failed share, a plain GET, and nothing', async () => {
  assert.equal((await readShare('?failed=1')).failed, true);
  const get = await readShare('?text=hello&url=https%3A%2F%2Fexample.com');
  assert.equal(get.combined, 'hello https://example.com/');
  assert.deepEqual(get.files, []);
  assert.equal(await readShare(''), null);
});

test('readSharedContent reads a shared text with a link', () => {
  const shared = readSharedContent('?title=Receipt&text=Lunch%20kimchi%20stew%209000%20won&url=https%3A%2F%2Fexample.com%2Fr%2F1');
  assert.equal(shared.title, 'Receipt');
  assert.equal(shared.url, 'https://example.com/r/1');
  assert.equal(shared.combined, 'Receipt Lunch kimchi stew 9000 won https://example.com/r/1');
});

test('readSharedContent collapses whitespace and keeps a repeated part once', () => {
  assert.equal(readSharedContent('?title=Note&text=Note&url=').combined, 'Note');
  assert.equal(readSharedContent('?text=a%0A%0A%20%20b').text, 'a b');
});

test('readSharedContent returns null when nothing usable was shared', () => {
  assert.equal(readSharedContent(''), null);
  assert.equal(readSharedContent('?title=&text=%20&url='), null);
});

test('readSharedContent drops a link that is not http or https', () => {
  assert.equal(readSharedContent('?url=javascript%3Aalert(1)'), null);
  assert.equal(readSharedContent('?text=hi&url=file%3A%2F%2F%2Fetc%2Fpasswd').url, '');
  assert.equal(readSharedContent('?url=not%20a%20url'), null);
});

test('readSharedContent cuts very long text', () => {
  const shared = readSharedContent(`?text=${'a'.repeat(MAX_SHARED_LENGTH + 500)}`);
  assert.equal(shared.text.length, MAX_SHARED_LENGTH);
  assert.ok(shared.combined.length <= MAX_SHARED_LENGTH);
});

test('the receiver declares only globals the app eslint config does not already know (no-redeclare, money-ledger#493)', () => {
  const source = fs.readFileSync(path.join(root, 'scripts/lib/share-target-sw.js'), 'utf8');
  const declared = [...source.matchAll(/\/\* global ([^*]*)\*\//g)].flatMap((m) => m[1].split(',').map((name) => name.trim()));
  assert.deepEqual(declared, ['indexedDB']);
  assert.match(source, /self\.crypto\.randomUUID\(\)/);
});
