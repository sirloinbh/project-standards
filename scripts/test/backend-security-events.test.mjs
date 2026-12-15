// Tests the managed backend file templates/security-events/backend/src/standard/security-events.ts (#1606) with a fake
// Express request and response and a fake fetch. Node runs the file directly by stripping the types.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createSecurityEvents, groupPath, STATUS_TYPES } from '../../templates/security-events/backend/src/standard/security-events.ts';

const URL = 'http://shared-security-api:3118/events';

function harness(over = {}) {
  const sent = [];
  const logs = [];
  const events = createSecurityEvents({
    url: URL,
    token: 'tok',
    log: (l) => logs.push(l),
    now: () => Date.UTC(2026, 11, 16),
    fetch: async (u, init) => {
      sent.push({ u, headers: init.headers, body: JSON.parse(init.body) });
      return { ok: true, status: 201 };
    },
    ...over,
  });
  const request = (status, path = '/api/entries/1', ip = '203.0.113.5') => {
    const res = new EventEmitter();
    res.statusCode = status;
    let nexted = false;
    events.middleware({ originalUrl: path, url: path, ip }, res, () => (nexted = true));
    res.emit('finish');
    assert.equal(nexted, true);
  };
  return { events, sent, logs, request };
}

test('groupPath keeps two segments and never a query string', () => {
  assert.equal(groupPath('/api/entries/12?token=secret'), '/api/entries');
  assert.equal(groupPath('/'), '/');
  assert.deepEqual(Object.keys(STATUS_TYPES), ['401', '403', '429']);
});

test('a burst of 429s is one aggregated event, not one per request', async () => {
  const { events, sent, request } = harness();
  for (let i = 0; i < 50; i++) request(429, `/api/entries/${i}?x=secret`, i % 2 ? '203.0.113.5' : '203.0.113.6');
  await events.flush();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].u, URL);
  assert.equal(sent[0].headers.authorization, 'Bearer tok');
  assert.equal(sent[0].body.type, 'app.rate_limited');
  assert.deepEqual(sent[0].body.details, { count: 50, window: '60s', distinctIps: 2, topPaths: { '/api/entries': 50 } });
  assert.ok(!JSON.stringify(sent[0].body).includes('secret'));
  await events.flush();
  assert.equal(sent.length, 1, 'a second flush with nothing counted sends nothing');
});

test('each kind gets its own event and other statuses are ignored', async () => {
  const { events, sent, request } = harness();
  request(200);
  request(404);
  request(401);
  request(403);
  request(403);
  await events.flush();
  assert.deepEqual(sent.map((s) => [s.body.type, s.body.details.count]).sort(), [['app.forbidden', 2], ['app.unauthorized', 1]]);
});

test('without a url or token nothing is counted or sent', async () => {
  for (const over of [{ url: '' }, { token: '' }]) {
    const { events, sent, request } = harness(over);
    request(429);
    await events.flush();
    assert.deepEqual(sent, []);
  }
});

test('a failed or refused send is one log line and never throws', async () => {
  const down = harness({ fetch: async () => { throw new Error('boom'); } });
  down.request(403);
  await down.events.flush();
  assert.deepEqual(down.logs, ['security events: app.forbidden not sent (Error)']);
  const refused = harness({ fetch: async () => ({ ok: false, status: 401 }) });
  refused.request(429);
  await refused.events.flush();
  assert.deepEqual(refused.logs, ['security events: app.rate_limited not stored (status 401)']);
});

test('start runs the timer and stop sends what is left', async () => {
  const { events, sent, request } = harness({ windowMs: 10_000 });
  events.start();
  events.start();
  request(401);
  await events.stop();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].body.details.window, '10s');
});
