// Tests the managed files templates/feedback/backend/src/standard/feedback.ts and templates/feedback/frontend/src/lib/feedback.ts (#1328)
// against fakes of the pg pool, Express and fetch. Node runs the files directly by stripping the types.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countAction,
  ACTIVE_USERS_SQL,
  FEEDBACK_SQL,
  markActiveUser,
  MAX_ACTIONS_PER_DAY,
  MAX_BODY_BYTES,
  MAX_FEEDBACK_PER_HOUR,
  MAX_USAGE_PER_MINUTE,
  normalizePath,
  parseAction,
  parseFeedback,
  registerFeedbackRoutes,
  saveFeedback,
} from '../../templates/feedback/backend/src/standard/feedback.ts';
import { sendFeedback, trackAction } from '../../templates/feedback/frontend/src/lib/feedback.ts';

const good = { category: 'idea', message: '  Add a rest timer  ', path: '/workouts/12?q=secret#top' };

function fakeApp() {
  const routes = {};
  return { routes, post: (path, handler) => (routes[`POST ${path}`] = handler), get: (path, handler) => (routes[`GET ${path}`] = handler) };
}
function fakeRes() {
  const res = { status(code) { res.code = code; return res; }, json(body) { res.body = body; return res; }, end() { res.ended = true; return res; } };
  return res;
}
function fakeDb({ failure, rows = [] } = {}) {
  const calls = [];
  return { calls, async query(text, values = []) { calls.push({ text, values }); if (failure) throw failure; return { rows }; } };
}

test('a page path loses its query and fragment, and numbers become :id', () => {
  assert.equal(normalizePath('/workouts/12?q=secret#top'), '/workouts/:id');
  assert.equal(normalizePath('workouts'), undefined);
  assert.equal(normalizePath('/' + 'x'.repeat(101)), undefined);
});

test('feedback keeps the category, the trimmed message and the clean path, and drops every other field', () => {
  assert.deepEqual(parseFeedback({ ...good, user: 'me', userAgent: 'x' }), { category: 'idea', message: 'Add a rest timer', path: '/workouts/:id' });
  for (const bad of [null, { ...good, category: 'praise' }, { ...good, message: '   ' }, { ...good, message: 'x'.repeat(2001) }, { ...good, message: 5 }, { ...good, path: 'x' }]) {
    assert.equal(parseFeedback(bad), undefined);
  }
  assert.ok(parseFeedback({ ...good, message: 'x'.repeat(2000) }));
});

test('an action is lower-case letters, digits and hyphens, at most 40, and nothing else', () => {
  assert.equal(parseAction({ action: 'save-workout' }), 'save-workout');
  for (const bad of [null, {}, { action: 'Save' }, { action: '-x' }, { action: 'a b' }, { action: 'a'.repeat(41) }, { action: 'x;drop' }, { action: 7 }]) {
    assert.equal(parseAction(bad), undefined);
  }
});

test('the tables hold no user, session, IP or user agent column', () => {
  assert.match(FEEDBACK_SQL, /CREATE TABLE IF NOT EXISTS feedback/);
  assert.match(FEEDBACK_SQL, /CREATE TABLE IF NOT EXISTS usage_counts/);
  assert.equal(/user|session|ip_|agent|email/i.test(FEEDBACK_SQL), false);
});

test('saveFeedback and countAction use parameters, never the input text, in the SQL', async () => {
  const db = fakeDb({ rows: [{ id: '7' }] });
  assert.equal(await saveFeedback(db, parseFeedback(good)), 7);
  assert.deepEqual(db.calls[0].values, ['idea', 'Add a rest timer', '/workouts/:id']);
  await countAction(db, 'save-workout');
  assert.deepEqual(db.calls[1].values, ['save-workout']);
  assert.equal(db.calls[1].text.includes('save-workout'), false);
  assert.match(db.calls[1].text, /ON CONFLICT \(day, action\) DO UPDATE SET count = usage_counts\.count \+ 1/);
  assert.match(db.calls[1].text, new RegExp(`< ${MAX_ACTIONS_PER_DAY}`));
  assert.match(db.calls[1].text, /Asia\/Seoul/);
});

test('POST /api/feedback stores a message (201), refuses a bad or large body, and caps the hourly rate', async () => {
  const app = fakeApp();
  const db = fakeDb({ rows: [{ id: 1 }] });
  let t = 10_000_000;
  registerFeedbackRoutes(app, { db, now: () => t });
  const post = app.routes['POST /api/feedback'];

  const ok = fakeRes();
  await post({ body: good, headers: {} }, ok);
  assert.equal(ok.code, 201);
  assert.deepEqual(ok.body, { id: 1 });
  assert.equal(db.calls[1].text.startsWith('DELETE FROM feedback'), true, 'the first store prunes old rows');

  const bad = fakeRes();
  await post({ body: { nope: 1 }, headers: {} }, bad);
  assert.equal(bad.code, 400);
  const large = fakeRes();
  await post({ body: good, headers: { 'content-length': String(MAX_BODY_BYTES + 1) } }, large);
  assert.equal(large.code, 413);

  let refused;
  for (let i = 0; i < MAX_FEEDBACK_PER_HOUR + 2; i++) {
    const res = fakeRes();
    await post({ body: good, headers: {} }, res);
    if (res.code === 429) refused = res;
  }
  assert.ok(refused, 'messages past the hourly cap are refused');
  t += 3_700_000;
  const again = fakeRes();
  await post({ body: good, headers: {} }, again);
  assert.equal(again.code, 201, 'a new hour stores again');
});

test('a feedback save failure is a 500 with a fixed message, and the log has no body', async () => {
  const app = fakeApp();
  registerFeedbackRoutes(app, { db: fakeDb({ failure: new Error('down') }) });
  const logged = [];
  const original = console.error;
  console.error = (line) => logged.push(line);
  const res = fakeRes();
  try { await app.routes['POST /api/feedback']({ body: { ...good, message: 'secret text' }, headers: {} }, res); } finally { console.error = original; }
  assert.equal(res.code, 500);
  assert.equal(res.body.error, 'The feedback could not be saved.');
  assert.match(logged[0], /feedback_save_failed/);
  assert.equal(logged[0].includes('secret'), false);
});

test('GET /api/feedback lists the newest messages with numeric ids', async () => {
  const app = fakeApp();
  const rows = [{ id: '5', category: 'bug', message: 'It crashed', path: '/today', created_at: '2026-12-07T01:00:00.000Z' }];
  const db = fakeDb({ rows });
  registerFeedbackRoutes(app, { db });
  const res = fakeRes();
  await app.routes['GET /api/feedback']({ headers: {} }, res);
  assert.deepEqual(res.body, { feedback: [{ id: 5, category: 'bug', message: 'It crashed', path: '/today', createdAt: '2026-12-07T01:00:00.000Z' }] });
  assert.match(db.calls[0].text, /ORDER BY created_at DESC, id DESC LIMIT 100/);
  const failing = fakeApp();
  registerFeedbackRoutes(failing, { db: fakeDb({ failure: new Error('down') }) });
  const original = console.error;
  console.error = () => {};
  const fail = fakeRes();
  try { await failing.routes['GET /api/feedback']({ headers: {} }, fail); } finally { console.error = original; }
  assert.equal(fail.code, 500);
});

test('POST /api/usage counts an action (204), refuses a bad name, drops past the minute cap, and hides a failure', async () => {
  const app = fakeApp();
  const db = fakeDb();
  let t = 20_000_000;
  registerFeedbackRoutes(app, { db, now: () => t });
  const post = app.routes['POST /api/usage'];
  const ok = fakeRes();
  await post({ body: { action: 'save-workout' }, headers: {} }, ok);
  assert.equal(ok.code, 204);
  assert.equal(db.calls[0].text.includes('usage_counts'), true);
  const bad = fakeRes();
  await post({ body: { action: 'Bad Name' }, headers: {} }, bad);
  assert.equal(bad.code, 400);
  const before = db.calls.length;
  for (let i = 0; i < MAX_USAGE_PER_MINUTE + 5; i++) await post({ body: { action: 'save-workout' }, headers: {} }, fakeRes());
  assert.ok(db.calls.length - before <= MAX_USAGE_PER_MINUTE, 'counts past the per-minute cap are dropped without a write');
  const failing = fakeApp();
  registerFeedbackRoutes(failing, { db: fakeDb({ failure: new Error('down') }) });
  const original = console.error;
  console.error = () => {};
  const quiet = fakeRes();
  try { await failing.routes['POST /api/usage']({ body: { action: 'x' }, headers: {} }, quiet); } finally { console.error = original; }
  assert.equal(quiet.code, 204);
});

// The browser side.
test('sendFeedback posts the message and the page, and explains a refusal or an unreachable server', async () => {
  let seen;
  const okFetch = async (url, init) => { seen = { url, init }; return new Response(JSON.stringify({ id: 3 }), { status: 201 }); };
  assert.deepEqual(await sendFeedback({ category: 'bug', message: 'It crashed', path: '/today' }, okFetch), { id: 3 });
  assert.equal(seen.url, '/api/feedback');
  assert.deepEqual(JSON.parse(seen.init.body), { category: 'bug', message: 'It crashed', path: '/today' });
  assert.equal(seen.init.credentials, 'same-origin');
  await assert.rejects(sendFeedback({ category: 'bug', message: 'x', path: '/' }, async () => new Response(JSON.stringify({ error: 'Too much feedback for now. Try again later.' }), { status: 429 })), /Too much feedback/);
  await assert.rejects(sendFeedback({ category: 'bug', message: 'x', path: '/' }, async () => new Response('oops', { status: 500 })), /could not be sent/);
  await assert.rejects(sendFeedback({ category: 'bug', message: 'x', path: '/' }, async () => { throw new TypeError('offline'); }), /Could not reach the server/);
});

test('trackAction sends only a valid name, never throws and never waits', async () => {
  const calls = [];
  trackAction('save-workout', async (url, init) => { calls.push({ url, init }); return new Response(null, { status: 204 }); });
  trackAction('Bad Name', async () => { throw new Error('must not be called'); });
  trackAction('x', () => { throw new Error('sync failure'); });
  trackAction('y', async () => { throw new Error('async failure'); });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/usage');
  assert.equal(calls[0].init.keepalive, true);
  assert.deepEqual(JSON.parse(calls[0].init.body), { action: 'save-workout' });
});

test('only the owner reads the feedback list; a request without req.user keeps working (#1328)', async () => {
  const app = fakeApp();
  registerFeedbackRoutes(app, { db: fakeDb() });
  const list = app.routes['GET /api/feedback'];
  for (const req of [{ headers: {} }, { headers: {}, user: { id: 'u1', role: 'owner' } }]) {
    const res = fakeRes();
    await list(req, res);
    assert.equal(res.code, undefined, 'answers 200 (no explicit status)');
  }
  const denied = fakeRes();
  await list({ headers: {}, user: { id: 'u2', role: 'user' } }, denied);
  assert.equal(denied.code, 403);
  assert.equal(denied.body.error, 'Only the owner can read feedback.');
});

test('active users are stored as a hash under a one-day secret, never the user id, and only when the app turns them on (#1328)', async () => {
  assert.match(ACTIVE_USERS_SQL, /usage_users/);
  const rows = [{ day: '2026-12-17', secret: 'day-secret' }];
  const on = fakeDb({ rows });
  const app = fakeApp();
  registerFeedbackRoutes(app, { db: on, activeUsers: true });
  await app.routes['POST /api/usage']({ body: { action: 'save' }, headers: {}, user: { id: 'user-secret-id', role: 'user' } }, fakeRes());
  const insert = on.calls.find((c) => c.text.includes('INSERT INTO usage_users'));
  assert.ok(insert, 'the user is marked active');
  assert.match(insert.values[1], /^[0-9a-f]{32}$/);
  assert.equal(JSON.stringify(on.calls).includes('user-secret-id'), false, 'the user id is never sent to the database');
  assert.ok(on.calls.some((c) => c.text.startsWith('DELETE FROM usage_day_secret WHERE day <')), 'earlier secrets are deleted');
  // The same user hashes to another value under another day's secret, so days cannot be linked.
  const other = fakeDb({ rows: [{ day: '2026-12-18', secret: 'another-secret' }] });
  await markActiveUser(other, 'user-secret-id');
  assert.notEqual(other.calls.find((c) => c.text.includes('INSERT INTO usage_users')).values[1], insert.values[1]);
  const off = fakeDb({ rows });
  const plain = fakeApp();
  registerFeedbackRoutes(plain, { db: off });
  await plain.routes['POST /api/usage']({ body: { action: 'save' }, headers: {}, user: { id: 'u' } }, fakeRes());
  assert.equal(off.calls.some((c) => c.text.includes('usage_users') || c.text.includes('usage_day_secret')), false);
  const anon = fakeDb({ rows });
  const noUser = fakeApp();
  registerFeedbackRoutes(noUser, { db: anon, activeUsers: true });
  await noUser.routes['POST /api/usage']({ body: { action: 'save' }, headers: {} }, fakeRes());
  assert.equal(anon.calls.some((c) => c.text.includes('INSERT INTO usage_users')), false, 'no user, nothing stored');
});
