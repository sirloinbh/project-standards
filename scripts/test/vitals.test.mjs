// Tests the managed files templates/vitals/backend/src/standard/vitals.ts and templates/vitals/frontend/src/lib/vitals.ts (#1344)
// against fakes of the pg pool, Express and the browser's PerformanceObserver. Node runs the files directly by stripping the types.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_BODY_BYTES,
  MAX_PER_MINUTE,
  normalizePath,
  parseVitals,
  registerVitalsRoutes,
  saveVitals,
  VITALS_SQL,
} from '../../templates/vitals/backend/src/standard/vitals.ts';
import { deviceKind, observeVitals } from '../../templates/vitals/frontend/src/lib/vitals.ts';

const beacon = { device: 'phone', path: '/workouts/12?q=secret#top', metrics: { LCP: 2100, INP: 180, CLS: 0.04 } };

function fakeApp() {
  const routes = {};
  return { routes, post: (path, handler) => (routes[path] = handler) };
}
function fakeRes() {
  const res = { status(code) { res.code = code; return res; }, json(body) { res.body = body; return res; }, end() { res.ended = true; return res; } };
  return res;
}
function fakeDb(failure) {
  const calls = [];
  return { calls, async query(text, values = []) { calls.push({ text, values }); if (failure) throw failure; return { rows: [] }; } };
}

test('a page path loses its query and fragment, and numbers become :id', () => {
  assert.equal(normalizePath('/workouts/12?q=secret#top'), '/workouts/:id');
  assert.equal(normalizePath('/a/1/b/22'), '/a/:id/b/:id');
  assert.equal(normalizePath('workouts'), undefined);
  assert.equal(normalizePath('/' + 'x'.repeat(101)), undefined);
  assert.equal(normalizePath(5), undefined);
});

test('a beacon keeps only the numeric metrics, the device and the clean path', () => {
  assert.deepEqual(parseVitals(beacon), [
    { name: 'LCP', value: 2100, path: '/workouts/:id', device: 'phone' },
    { name: 'INP', value: 180, path: '/workouts/:id', device: 'phone' },
    { name: 'CLS', value: 0.04, path: '/workouts/:id', device: 'phone' },
  ]);
  const extra = parseVitals({ ...beacon, user: 'me', userAgent: 'x', metrics: { LCP: 5, name: 'a' } });
  assert.deepEqual(extra?.map((s) => Object.keys(s).sort().join()), ['device,name,path,value']);
});

test('broken beacons are refused', () => {
  assert.equal(parseVitals(null), undefined);
  assert.equal(parseVitals({ ...beacon, device: 'tv' }), undefined);
  assert.equal(parseVitals({ ...beacon, path: 'x' }), undefined);
  assert.equal(parseVitals({ ...beacon, metrics: null }), undefined);
  assert.equal(parseVitals({ ...beacon, metrics: { LCP: -1, INP: 'fast', CLS: NaN } }), undefined);
  assert.equal(parseVitals({ ...beacon, metrics: { LCP: 700_000, CLS: 500 } }), undefined, 'values past the plausible range are dropped');
});

test('saveVitals writes all samples in one statement with parameters', async () => {
  const db = fakeDb();
  await saveVitals(db, parseVitals(beacon));
  assert.equal(db.calls.length, 1);
  assert.match(db.calls[0].text, /^INSERT INTO web_vitals \(name, value, path, device\) VALUES \(\$1, \$2, \$3, \$4\), \(\$5/);
  assert.equal(db.calls[0].values.length, 12);
  assert.match(VITALS_SQL, /CREATE TABLE IF NOT EXISTS web_vitals/);
});

test('the route stores a beacon (204), refuses a bad or large body, and caps the rate', async () => {
  const app = fakeApp();
  const db = fakeDb();
  let t = 10_000_000;
  registerVitalsRoutes(app, { db, now: () => t });
  const post = app.routes['/api/vitals'];

  const ok = fakeRes();
  await post({ body: beacon, headers: {} }, ok);
  assert.equal(ok.code, 204);
  assert.equal(db.calls[0].text.startsWith('INSERT'), true);
  assert.equal(db.calls[1].text.startsWith('DELETE FROM web_vitals'), true, 'the first store prunes old samples');

  const bad = fakeRes();
  await post({ body: { nope: 1 }, headers: {} }, bad);
  assert.equal(bad.code, 400);

  const large = fakeRes();
  await post({ body: beacon, headers: { 'content-length': String(MAX_BODY_BYTES + 1) } }, large);
  assert.equal(large.code, 413);

  const before = db.calls.length;
  for (let i = 0; i < MAX_PER_MINUTE + 5; i++) await post({ body: beacon, headers: {} }, fakeRes());
  assert.ok(db.calls.length - before <= MAX_PER_MINUTE, 'beacons past the per-minute cap are dropped without a write');
  t += 61_000;
  const again = fakeRes();
  const writes = db.calls.length;
  await post({ body: beacon, headers: {} }, again);
  assert.equal(db.calls.length > writes, true, 'a new minute stores again');
});

test('a database failure is a quiet 204 and the log has no body', async () => {
  const app = fakeApp();
  registerVitalsRoutes(app, { db: fakeDb(new Error('down')) });
  const logged = [];
  const original = console.error;
  console.error = (line) => logged.push(line);
  const res = fakeRes();
  try { await app.routes['/api/vitals']({ body: beacon, headers: {} }, res); } finally { console.error = original; }
  assert.equal(res.code, 204);
  assert.match(logged[0], /vitals_save_failed/);
  assert.equal(logged[0].includes('secret'), false);
});

// The browser side: a fake `observe` hands the entries to the collector.
function collect(feed) {
  const handlers = {};
  const read = observeVitals((type, onEntries) => { handlers[type] = onEntries; });
  feed(handlers);
  return read();
}

test('LCP is the last candidate, INP the slowest interaction, CLS the largest burst', () => {
  const metrics = collect((h) => {
    h['largest-contentful-paint']([{ startTime: 900 }, { startTime: 1800 }]);
    h.event([{ duration: 90, interactionId: 1 }, { duration: 300, interactionId: 2 }, { duration: 999, interactionId: 0 }]);
    h['layout-shift']([
      { startTime: 100, value: 0.05, hadRecentInput: false },
      { startTime: 600, value: 0.05, hadRecentInput: false }, // same burst: 0.10
      { startTime: 4000, value: 0.03, hadRecentInput: false }, // new burst
      { startTime: 4100, value: 0.5, hadRecentInput: true }, // after input: ignored
    ]);
  });
  assert.equal(metrics.LCP, 1800);
  assert.equal(metrics.INP, 300);
  assert.ok(Math.abs(metrics.CLS - 0.1) < 1e-9);
});

test('a page with no entries reports no metric, and deviceKind tells a phone from a desktop', () => {
  assert.deepEqual(collect(() => {}), {});
  const win = (innerWidth, coarse) => ({ innerWidth, matchMedia: () => ({ matches: coarse }) });
  assert.equal(deviceKind(win(390, false)), 'phone');
  assert.equal(deviceKind(win(1280, true)), 'phone');
  assert.equal(deviceKind(win(1280, false)), 'desktop');
});
