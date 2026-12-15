import assert from 'node:assert/strict';
import test from 'node:test';
import { consentUrl, createAuthMiddleware, createUseUser, fetchUser, meHandler, requireRole, sessionCookies, signInUrl, signOutUrl } from '../../packages/auth-client/index.mjs';

const USER = { id: 'u1', email: 'owner@example.com', name: 'Owner', image: null, role: 'owner', plan: 'free', timeZone: 'Asia/Seoul', locale: 'ko', consentVersion: null };

// A fake auth service: answers get-session from a table of tokens and records every call.
function fakeAuth(sessions = { good: USER }) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, cookie: init.headers.cookie, ...(init.headers['x-request-id'] ? { requestId: init.headers['x-request-id'] } : {}) });
    if (fetch.down) throw new Error('connect ECONNREFUSED');
    if (fetch.status) return { ok: false, status: fetch.status, json: async () => ({}) };
    const token = /session_token=([^;]+)/.exec(init.headers.cookie)?.[1];
    return { ok: true, status: 200, json: async () => (sessions[token] ? { user: sessions[token], session: {} } : null) };
  };
  return { fetch, calls };
}

// Runs the middleware once and reports what it did.
async function call(middleware, { url = '/api/sets', cookie, requestId } = {}) {
  const req = { originalUrl: url, headers: cookie ? { cookie } : {} };
  const out = { next: false, status: null, body: null, user: undefined };
  const res = {
    locals: requestId === undefined ? {} : { requestId },
    status(code) {
      out.status = code;
      return res;
    },
    json(body) {
      out.body = body;
    },
  };
  await middleware(req, res, () => {
    out.next = true;
  });
  out.user = req.user;
  return out;
}

test('a valid shared session sets req.user and forwards only the session cookies', async () => {
  const { fetch, calls } = fakeAuth();
  const mw = createAuthMiddleware({ authUrl: 'http://shared-auth-api:3110/', fetch });
  const out = await call(mw, { cookie: 'theme=dark; __Secure-sirloinbh.session_token=good; workout_x=1' });
  assert.equal(out.next, true);
  assert.deepEqual(out.user, USER);
  assert.deepEqual(calls, [{ url: 'http://shared-auth-api:3110/api/auth/get-session', cookie: '__Secure-sirloinbh.session_token=good' }]);
});

test('no session cookie, or a session the auth service rejects, gets 401', async () => {
  const { fetch, calls } = fakeAuth();
  const mw = createAuthMiddleware({ authUrl: 'http://auth', fetch });
  assert.deepEqual(await call(mw, { cookie: 'theme=dark' }), { next: false, status: 401, body: { error: 'unauthorized' }, user: undefined });
  assert.equal(calls.length, 0, 'no call without a session cookie');
  const out = await call(mw, { cookie: 'sirloinbh.session_token=expired' });
  assert.deepEqual([out.next, out.status], [false, 401]);
});

test('an unreachable or failing auth service gets 503, never a pass', async () => {
  const { fetch } = fakeAuth();
  const mw = createAuthMiddleware({ authUrl: 'http://auth', fetch });
  fetch.down = true;
  assert.deepEqual(await call(mw, { cookie: 'sirloinbh.session_token=good' }), { next: false, status: 503, body: { error: 'auth_unavailable' }, user: undefined });
  fetch.down = false;
  fetch.status = 500;
  assert.equal((await call(mw, { cookie: 'sirloinbh.session_token=good' })).status, 503);
});

test('successful checks are cached for cacheMs; failures are not', async () => {
  let clock = 1_000;
  const { fetch, calls } = fakeAuth();
  const mw = createAuthMiddleware({ authUrl: 'http://auth', fetch, cacheMs: 30_000, now: () => clock });
  await call(mw, { cookie: 'sirloinbh.session_token=good' });
  clock += 29_999;
  assert.equal((await call(mw, { cookie: 'sirloinbh.session_token=good' })).next, true);
  assert.equal(calls.length, 1, 'second request served from the cache');
  clock += 2;
  await call(mw, { cookie: 'sirloinbh.session_token=good' });
  assert.equal(calls.length, 2, 'checked again after cacheMs');
  await call(mw, { cookie: 'sirloinbh.session_token=bad' });
  await call(mw, { cookie: 'sirloinbh.session_token=bad' });
  assert.equal(calls.length, 4, 'a rejected session is asked every time');
});

test('public paths such as the health check need no session', async () => {
  const { fetch, calls } = fakeAuth();
  const mw = createAuthMiddleware({ authUrl: 'http://auth', fetch });
  assert.equal((await call(mw, { url: '/api/health?x=1' })).next, true);
  assert.equal((await call(mw, { url: '/api/healthz' })).status, 401, 'only the exact path or its children');
  assert.equal(calls.length, 0);
  assert.throws(() => createAuthMiddleware({ fetch }), /authUrl is required/);
});

test('sessionCookies keeps only the shared session cookies', () => {
  assert.equal(sessionCookies('a=1; sirloinbh.session_data=d; x.sirloinbh.session_token=no; sirloinbh.session_token=t'), 'sirloinbh.session_data=d; sirloinbh.session_token=t');
  assert.equal(sessionCookies(undefined), '');
});

test('meHandler returns req.user; fetchUser maps the answer to a status', async () => {
  let sent;
  meHandler({ user: USER }, { json: (b) => (sent = b) });
  assert.deepEqual(sent, { user: USER });
  const answer = (status, body) => async () => ({ ok: status < 400, status, json: async () => body });
  assert.deepEqual(await fetchUser({ fetch: answer(200, { user: USER }) }), { status: 'signed-in', user: USER });
  assert.deepEqual(await fetchUser({ fetch: answer(401, {}) }), { status: 'signed-out', user: null });
  assert.deepEqual(await fetchUser({ fetch: answer(503, {}) }), { status: 'error', user: null });
  assert.deepEqual(await fetchUser({ fetch: async () => { throw new Error('offline'); } }), { status: 'error', user: null });
});

test('sign-in and sign-out links point at the auth service and carry the return address', () => {
  assert.equal(signInUrl('https://auth.daysofme.com/', 'https://workout-memo.daysofme.com/logs?a=1'), 'https://auth.daysofme.com/sign-in?returnTo=https%3A%2F%2Fworkout-memo.daysofme.com%2Flogs%3Fa%3D1');
  assert.equal(signOutUrl('https://auth.daysofme.com', 'https://workout-memo.daysofme.com'), 'https://auth.daysofme.com/sign-out?returnTo=https%3A%2F%2Fworkout-memo.daysofme.com');
});

test('useUser starts loading, then shows the fetched state; a late answer after unmount is dropped', async () => {
  // Minimal stand-ins for React's hooks: one state slot and one effect.
  const run = (fetch) => {
    let state;
    let cleanup;
    const useState = (initial) => [state ?? (state = initial), (next) => (state = next)];
    const useEffect = (effect) => {
      cleanup = effect();
    };
    const useUser = createUseUser({ useState, useEffect });
    const first = useUser({ fetch });
    return { first, read: () => state, unmount: () => cleanup() };
  };
  const ok = async () => ({ ok: true, status: 200, json: async () => ({ user: USER }) });
  const mounted = run(ok);
  assert.deepEqual(mounted.first, { status: 'loading', user: null });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(mounted.read(), { status: 'signed-in', user: USER });

  const gone = run(ok);
  gone.unmount();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(gone.read(), { status: 'loading', user: null });
});

test('the request ID goes to the auth service as X-Request-Id when it is valid (#1082)', async () => {
  const { fetch, calls } = fakeAuth();
  const auth = createAuthMiddleware({ authUrl: 'http://auth', fetch, cacheMs: 0 });
  await call(auth, { cookie: 'sirloinbh.session_token=good', requestId: '5f0c-ab.1_x' });
  assert.equal(calls[0].requestId, '5f0c-ab.1_x');
});

test('no X-Request-Id without an ID, and an invalid ID is not forwarded (#1082)', async () => {
  const { fetch, calls } = fakeAuth();
  const auth = createAuthMiddleware({ authUrl: 'http://auth', fetch, cacheMs: 0 });
  await call(auth, { cookie: 'sirloinbh.session_token=good' });
  await call(auth, { cookie: 'sirloinbh.session_token=good', requestId: 'bad id\r\nx: y' });
  await call(auth, { cookie: 'sirloinbh.session_token=good', requestId: 'a'.repeat(129) });
  assert.deepEqual(calls.map((c) => c.requestId), [undefined, undefined, undefined]);
});

test('role, plan and consent version come from the session; missing values mean the least privilege (#1594)', async () => {
  const { fetch } = fakeAuth({ owner: USER, guest: { id: 'u2', email: 'g@example.net', name: 'G', image: null, role: 'user', plan: 'pro', consentVersion: '2026-12' }, old: { id: 'u3' }, odd: { id: 'u4', role: 'admin', plan: '', consentVersion: 5 } });
  const mw = createAuthMiddleware({ authUrl: 'http://auth', fetch });
  assert.deepEqual((await call(mw, { cookie: 'sirloinbh.session_token=owner' })).user, USER);
  const guest = (await call(mw, { cookie: 'sirloinbh.session_token=guest' })).user;
  assert.deepEqual([guest.role, guest.plan, guest.consentVersion], ['user', 'pro', '2026-12']);
  const old = (await call(mw, { cookie: 'sirloinbh.session_token=old' })).user;
  assert.deepEqual([old.role, old.plan, old.consentVersion], ['user', 'free', null]);
  const odd = (await call(mw, { cookie: 'sirloinbh.session_token=odd' })).user;
  assert.deepEqual([odd.role, odd.plan, odd.consentVersion], ['user', 'free', null]);
});

test('requireRole lets the owner through and refuses a user and a missing user (#1594)', () => {
  const run = (user, ...roles) => {
    const out = { next: false, status: null, body: null };
    const res = { status: (c) => ((out.status = c), res), json: (b) => void (out.body = b) };
    requireRole(...roles)({ user }, res, () => (out.next = true));
    return out;
  };
  assert.equal(run({ role: 'owner' }, 'owner').next, true);
  assert.deepEqual(run({ role: 'user' }, 'owner'), { next: false, status: 403, body: { error: 'forbidden' } });
  assert.deepEqual(run(undefined, 'owner'), { next: false, status: 401, body: { error: 'unauthorized' } });
  assert.equal(run({ role: 'user' }, 'owner', 'user').next, true);
  assert.throws(() => requireRole(), /at least one role/);
});

test('the app name goes to the auth service as X-Sirloinbh-App, and its 403 becomes owner_only (#1592)', async () => {
  const seen = [];
  const fetch = async (_url, init) => {
    seen.push(init.headers['x-sirloinbh-app']);
    return { ok: false, status: 403, json: async () => ({}) };
  };
  const out = await call(createAuthMiddleware({ authUrl: 'http://auth', fetch, app: 'workout-memo' }), { cookie: 'sirloinbh.session_token=good' });
  assert.deepEqual([out.next, out.status, out.body, seen], [false, 403, { error: 'owner_only' }, ['workout-memo']]);
  const none = fakeAuth();
  await call(createAuthMiddleware({ authUrl: 'http://auth', fetch: none.fetch }), { cookie: 'sirloinbh.session_token=good' });
  assert.equal('x-sirloinbh-app' in none.calls[0], false);
});

test('the 403 keeps its reason, and fetchUser reports consent-required and owner-only (#1593)', async () => {
  for (const error of ['owner_only', 'consent_required', 'sensitive_consent_required']) {
    const fetch = async () => ({ ok: false, status: 403, json: async () => ({ error }) });
    const out = await call(createAuthMiddleware({ authUrl: 'http://auth', fetch, app: 'x' }), { cookie: 'sirloinbh.session_token=good' });
    assert.deepEqual([out.status, out.body], [403, { error }]);
  }
  const odd = async () => ({ ok: false, status: 403, json: async () => ({ error: 'whatever' }) });
  assert.deepEqual((await call(createAuthMiddleware({ authUrl: 'http://auth', fetch: odd }), { cookie: 'sirloinbh.session_token=good' })).body, { error: 'owner_only' });
  const me = (error) => async () => ({ ok: false, status: 403, json: async () => ({ error }) });
  assert.deepEqual(await fetchUser({ fetch: me('consent_required') }), { status: 'consent-required', user: null });
  assert.deepEqual(await fetchUser({ fetch: me('sensitive_consent_required') }), { status: 'consent-required', user: null });
  assert.deepEqual(await fetchUser({ fetch: me('owner_only') }), { status: 'owner-only', user: null });
  assert.deepEqual(await fetchUser({ fetch: me('x') }), { status: 'error', user: null });
  assert.equal(consentUrl('https://auth.daysofme.com/', 'https://a.daysofme.com/x?y=1'), 'https://auth.daysofme.com/consent?returnTo=https%3A%2F%2Fa.daysofme.com%2Fx%3Fy%3D1');
});

test('the profile fields come from the session and default to Seoul and Korean (#1599)', async () => {
  const { fetch } = fakeAuth({ a: { id: 'u5', timeZone: 'America/New_York', locale: 'en' }, b: { id: 'u6', timeZone: '', locale: 3 } });
  const mw = createAuthMiddleware({ authUrl: 'http://auth', fetch });
  const a = (await call(mw, { cookie: 'sirloinbh.session_token=a' })).user;
  assert.deepEqual([a.timeZone, a.locale], ['America/New_York', 'en']);
  const b = (await call(mw, { cookie: 'sirloinbh.session_token=b' })).user;
  assert.deepEqual([b.timeZone, b.locale], ['Asia/Seoul', 'ko']);
});

test('userLimit answers 429 with Retry-After above the limit, counts per user, and tells onLimit once per window (#1326)', async () => {
  let at = 1_000_000;
  const told = [];
  const { fetch } = fakeAuth({ a: { id: 'ua' }, b: { id: 'ub' } });
  const mw = createAuthMiddleware({ authUrl: 'http://auth', fetch, now: () => at, userLimit: { max: 3, windowMs: 60_000 }, onLimit: (info) => told.push(info) });
  const headers = [];
  const run = async (token) => {
    const req = { originalUrl: '/api/x', headers: { cookie: `sirloinbh.session_token=${token}` } };
    const out = { next: false, status: null, body: null };
    const res = { locals: {}, set: (k, v) => headers.push([k, v]), status: (c) => ((out.status = c), res), json: (b) => void (out.body = b) };
    await mw(req, res, () => (out.next = true));
    return out;
  };
  for (let i = 0; i < 3; i++) assert.equal((await run('a')).next, true);
  const over = await run('a');
  assert.deepEqual([over.next, over.status, over.body], [false, 429, { error: 'rate_limited' }]);
  assert.deepEqual(headers.at(-1), ['Retry-After', '60']);
  await run('a');
  assert.deepEqual(told, [{ userId: 'ua', count: 4, windowMs: 60_000 }], 'told once per window');
  assert.equal((await run('b')).next, true, 'another user is not affected');
  at += 60_000;
  assert.equal((await run('a')).next, true, 'the window passed');
});

test('without userLimit nothing is counted, and a throwing onLimit never breaks the request (#1326)', async () => {
  const { fetch } = fakeAuth();
  const mw = createAuthMiddleware({ authUrl: 'http://auth', fetch });
  for (let i = 0; i < 50; i++) assert.equal((await call(mw, { cookie: 'sirloinbh.session_token=good' })).next, true);
  const boom = createAuthMiddleware({ authUrl: 'http://auth', fetch, userLimit: { max: 1, windowMs: 1000 }, onLimit: () => { throw new Error('x'); } });
  await call(boom, { cookie: 'sirloinbh.session_token=good' });
  assert.equal((await call(boom, { cookie: 'sirloinbh.session_token=good' })).status, 429);
});
