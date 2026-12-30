// The shared route modules describe what they answer (#1926): every route has an entry with a response schema, and the real
// answers of the modules match it. The Level routes are checked with real Zod and a database in standard-level.test.ts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { registerZodStub } from './zod-stub.mjs';

registerZodStub();
const template = (rel) => new URL(`../../templates/${rel}`, import.meta.url);
const load = (folder, file = folder) => import(template(`${folder}/backend/src/standard/${file}.ts`).href);
const { settingsOperations } = await load('user-settings', 'user-settings-operations');
const { meSummaryOperations } = await load('me-summary', 'me-summary-operations');
const { feedbackOperations } = await load('feedback', 'feedback-operations');
const { pushOperations } = await load('web-push', 'web-push-operations');
const { settingsHandlers } = await load('user-settings');
const { registerMeSummary } = await load('me-summary');
const { registerFeedbackRoutes } = await load('feedback');
const { registerPushRoutes } = await load('web-push');
const { expectResponse, responseProblems } = await import(template('app/backend/test/standard/response.ts').href);

/** Collects the routes a module registers; `call` runs one and returns the answer as the client reads it. */
function fakeApp() {
  const routes = {};
  const app = Object.fromEntries(['get', 'put', 'post', 'delete'].map((m) => [m, (path, handler) => (routes[`${m.toUpperCase()} ${path}`] = handler)]));
  const call = async (route, { user, body } = {}) => {
    const answer = { status: 200, data: {} };
    await new Promise((resolve, reject) => {
      const res = {
        status: (code) => ((answer.status = code), res),
        set: () => res,
        json: (data) => resolve((answer.data = JSON.parse(JSON.stringify(data)))),
        end: () => resolve(),
      };
      Promise.resolve(routes[route]({ user, body, headers: {} }, res, reject)).catch(reject);
    });
    return answer;
  };
  return { app, routes, call };
}

const user = { id: 'u1', role: 'owner' };
const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/1', keys: { p256dh: 'p', auth: 'a' } };
// Answers each statement with rows that fit any of the modules' queries.
const row = { time_zone: 'Asia/Seoul', weight_unit: 'kg', currency: 'KRW', id: 7, category: 'idea', message: 'm', path: '/', created_at: new Date(0), n: 2, last: new Date(0), endpoint: 'e', p256dh: 'p', auth: 'a' };
const db = { query: async () => ({ rows: [row] }), connect: async () => ({ query: async () => ({ rows: [row] }), release() {} }) };

const modules = {
  'user-settings': {
    operations: settingsOperations,
    register(app) {
      const { get, put } = settingsHandlers(db);
      app.get('/api/settings', get);
      app.put('/api/settings', put);
    },
    calls: [['GET /api/settings', 200], ['PUT /api/settings', 200, { timeZone: 'Asia/Seoul', weightUnit: 'lb', currency: 'USD' }], ['PUT /api/settings', 400, {}]],
  },
  'me-summary': {
    operations: meSummaryOperations,
    register: (app) => registerMeSummary(app, { app: 'x', pool: db, tables: [['items', 'updated_at'], ['notes']] }),
    calls: [['GET /api/me/summary', 200]],
  },
  feedback: {
    operations: feedbackOperations,
    register: (app) => registerFeedbackRoutes(app, { db }),
    calls: [['POST /api/feedback', 201, { category: 'idea', message: 'm', path: '/' }], ['POST /api/feedback', 400, {}], ['GET /api/feedback', 200], ['POST /api/usage', 204, { action: 'save' }], ['POST /api/usage', 400, {}]],
  },
  'web-push': {
    operations: pushOperations,
    register: (app) => registerPushRoutes(app, { db, vapid: { publicKey: 'p', privateKey: 'k', subject: 'mailto:x@example.com' }, send: async () => {} }),
    calls: [['GET /api/push/config', 200], ['PUT /api/push/subscription', 200, subscription], ['PUT /api/push/subscription', 400, {}], ['DELETE /api/push/subscription', 200, subscription], ['DELETE /api/push/subscriptions', 200, {}], ['POST /api/push/test', 200]],
  },
};

for (const [name, { operations, register, calls }] of Object.entries(modules)) {
  test(`${name}: every route is described, and its answers match`, async () => {
    const { app, routes, call } = fakeApp();
    register(app);
    assert.deepEqual(Object.keys(operations).sort(), Object.keys(routes).sort());
    for (const [route, op] of Object.entries(operations)) {
      assert.ok(op.response || op.status[0] === 204, `${route} has a response schema`);
      assert.ok(calls.some(([r, status]) => r === route && status === op.status[0]), `${route} is called below`);
    }
    for (const [route, status, body] of calls) {
      const answer = await call(route, { user, body });
      assert.equal(answer.status, status, route);
      expectResponse(operations, route, answer);
      if (status !== 200) continue;
      assert.notDeepEqual(responseProblems(operations, route, { status, data: { ...answer.data, extra: 1 } }), [], `${route}: an extra field is found`);
      const [first] = Object.keys(answer.data);
      assert.notDeepEqual(responseProblems(operations, route, { status, data: { ...answer.data, [first]: undefined } }), [], `${route}: a missing field is found`);
    }
  });
}

test('every Level route has a response schema', () => {
  const source = fs.readFileSync(template('app/backend/src/standard/level.ts'), 'utf8');
  const table = /export const levelOperations[^\n]*\n([\s\S]*?)\n\};/.exec(source)[1].split('\n');
  assert.equal(table.length, (source.match(/^ {2}app\.(get|put|post|delete)\(/gm) ?? []).length);
  for (const line of table) assert.match(line, / response: (view|created|done), status: \[/);
});
