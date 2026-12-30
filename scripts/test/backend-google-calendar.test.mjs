// Tests the managed backend files of templates/google-calendar (#1723) against a stand-in for Google's servers.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { checkState, decryptToken, encryptToken, makeState, parseKey } from '../../templates/google-calendar/backend/src/standard/calendar-crypto.ts';
import { eventIdFor, planSync } from '../../templates/google-calendar/backend/src/standard/calendar-sync-plan.ts';
import { googleCalendarClient, GoogleError } from '../../templates/google-calendar/backend/src/standard/google-calendar.ts';

const key = randomBytes(32);
const config = { clientId: 'id', clientSecret: 'secret', redirectUri: 'https://x.test/cb' };
const event = { summary: 's', date: '2026-11-30', description: 'd' };
const item = { source: 'schedule_item', sourceId: 7, date: '2026-11-30', summary: 'Read (1 h)' };

const ok = (body, status = 200) => new Response(JSON.stringify(body), { status });
function stub(answer, options = {}) {
  const calls = [];
  const client = googleCalendarClient({
    calendarName: 'Study log',
    ...options,
    fetch: async (url, init) => {
      const call = { url, method: init.method ?? 'GET', body: init.body ? String(init.body) : null, auth: new Headers(init.headers).get('authorization') };
      calls.push(call);
      return answer(call);
    },
  });
  return { client, calls };
}

// Written by study-log's own code before the move: stored tokens and the events already in Google must stay valid.
test('ids and stored tokens made before the move are still the same', () => {
  assert.equal(eventIdFor('c', item, 0), 'ee9adc564377f6de916b3892d5f013d05948fbfeac3cd4b215c5646a698673ee');
  assert.equal(eventIdFor('calendar-1', { source: 'exercise_review', sourceId: 12 }, 1), 'aed6238c9e241f6a641baa56c2e62fb79b960430f4d3bab9118557611322eb07');
  const old = Buffer.alloc(32, 7);
  assert.equal(decryptToken('hHlLTQKHcyHnxw8c3lu+CJQujJjjeSIFOtZA7+s9VRq5G4DFrCV3MHpzAao=', old), '1//refresh-token');
  assert.equal(checkState('601000.cioVmzrJYSEvpZZJ.G5Upf1TCOdlQBaCY10AN6Qf7t2exlaOr2vSP90tTNoE', old, 'user-a', 2_000), true);
});

test('a token is stored encrypted, read back with the key, and refused with another key or a change', () => {
  const stored = encryptToken('1//refresh-token', key);
  assert.ok(!stored.includes('refresh-token'));
  assert.notEqual(stored, encryptToken('1//refresh-token', key), 'a fresh iv each time');
  assert.equal(decryptToken(stored, key), '1//refresh-token');
  assert.throws(() => decryptToken(stored, randomBytes(32)));
  const raw = Buffer.from(stored, 'base64');
  raw[raw.length - 1] ^= 1;
  assert.throws(() => decryptToken(raw.toString('base64'), key));
});

test('the key must be 32 bytes of base64', () => {
  assert.equal(parseKey(undefined), undefined);
  assert.equal(parseKey('short'), undefined);
  assert.deepEqual(parseKey(key.toString('base64')), key);
});

test('the sign-in state is accepted only when signed, fresh, untouched and from the same user', () => {
  const state = makeState(key, 'user-a', 1_000);
  assert.equal(checkState(state, key, 'user-a', 2_000), true);
  assert.equal(checkState(state, key, 'user-b', 2_000), false, 'another user');
  assert.equal(checkState(state, key, '', 2_000), false, 'no user');
  assert.equal(checkState(state, key, 'user-a', 1_000 + 11 * 60 * 1000), false, 'expired');
  assert.equal(checkState(state, randomBytes(32), 'user-a', 2_000), false, 'another key');
  const [expiry, nonce, signature] = state.split('.');
  assert.equal(checkState(`${Number(expiry) + 1}.${nonce}.${signature}`, key, 'user-a', 2_000), false);
  assert.equal(checkState('nonsense', key, 'user-a'), false);
});

test('the plan creates new items, moves changed ones and removes the ones that are gone', () => {
  const at = (sourceId, date, summary = 'S') => ({ source: 'schedule_item', sourceId, date, summary });
  const plan = planSync(
    [at(1, '2026-11-25'), at(2, '2026-11-27'), at(3, '2026-11-28', 'new'), at(4, '2026-12-01')],
    [
      { ...at(1, '2026-11-25'), eventId: 'a' },
      { ...at(2, '2026-11-26'), eventId: 'b' },
      { ...at(3, '2026-11-28'), eventId: 'c' },
      { ...at(9, '2026-11-30'), eventId: 'd' },
      { source: 'review', sourceId: 1, date: '2026-11-25', summary: 'S', eventId: 'e' },
    ],
  );
  assert.deepEqual(plan.create, [at(4, '2026-12-01')]);
  assert.deepEqual(plan.update, [{ ...at(2, '2026-11-27'), eventId: 'b' }, { ...at(3, '2026-11-28', 'new'), eventId: 'c' }]);
  assert.deepEqual(plan.remove.map((i) => [i.source, i.sourceId, i.eventId]), [['schedule_item', 9, 'd'], ['review', 1, 'e']]);
  assert.deepEqual(planSync([], []), { create: [], update: [], remove: [] });
  // The same id in two sources is two events.
  const two = planSync([{ ...at(1, '2026-11-25'), source: 'review' }], [{ ...at(1, '2026-11-25'), eventId: 'a' }]);
  assert.equal(two.create.length, 1);
  assert.equal(two.remove.length, 1);
});

test('an event id is the same on every try and differs per calendar, item and generation', () => {
  const id = eventIdFor('c', item, 0);
  assert.equal(id, eventIdFor('c', { ...item, date: '2027-01-01', summary: 'other' }, 0), 'a moved or renamed item keeps its id');
  assert.equal(id, eventIdFor('c', { ...item, sourceId: '7' }, 0), 'pg gives a bigint as text');
  assert.match(id, /^[a-v0-9]{5,1024}$/, 'the characters and length Google allows');
  const others = [eventIdFor('d', item, 0), eventIdFor('c', { ...item, source: 'review' }, 0), eventIdFor('c', { ...item, sourceId: 8 }, 0), eventIdFor('c', item, 1)];
  assert.equal(new Set([id, ...others]).size, 5);
});

test('the sign-in address asks for offline access to calendars this app creates only, unless the app names scopes', () => {
  const url = new URL(stub(() => ok({})).client.authUrl(config, 'st'));
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/calendar.app.created');
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.equal(url.searchParams.get('prompt'), 'consent');
  assert.equal(url.searchParams.get('state'), 'st');
  assert.equal(url.searchParams.get('redirect_uri'), config.redirectUri);
  const two = new URL(stub(() => ok({}), { scopes: ['scope-a', 'scope-b'] }).client.authUrl(config, 'st'));
  assert.equal(two.searchParams.get('scope'), 'scope-a scope-b');
});

test('the client exchanges a code, refreshes access and makes a calendar with all-day events', async () => {
  const { client, calls } = stub((call) => {
    if (call.url.endsWith('/token')) return ok(call.body.includes('authorization_code') ? { refresh_token: 'R' } : { access_token: 'A' });
    return ok(call.url.endsWith('/calendars') ? { id: 'cal@group' } : {});
  });
  assert.equal(await client.exchangeCode(config, 'code'), 'R');
  assert.equal(await client.accessToken(config, 'R'), 'A');
  assert.equal(await client.createCalendar('A', 'Study log'), 'cal@group');
  assert.deepEqual(JSON.parse(calls[2].body), { summary: 'Study log', timeZone: 'Asia/Seoul' });
  assert.equal(await client.insertEvent('A', 'cal@group', 'ev100', event), true);
  const sent = calls.at(-1);
  assert.equal(sent.url, 'https://www.googleapis.com/calendar/v3/calendars/cal%40group/events');
  assert.equal(sent.auth, 'Bearer A');
  assert.deepEqual(JSON.parse(sent.body), {
    id: 'ev100',
    summary: 's',
    description: 'd',
    start: { date: '2026-11-30' },
    end: { date: '2026-12-01' },
    transparency: 'transparent',
    reminders: { useDefault: false },
  });
});

test('an insert says false when Google already has the id, and eventExists tells a deleted event apart', async () => {
  assert.equal(await stub(() => ok({}, 409)).client.insertEvent('A', 'c', 'e', event), false);
  assert.equal(await stub(() => ok({ status: 'confirmed' })).client.eventExists('A', 'c', 'e'), true);
  assert.equal(await stub(() => ok({ status: 'cancelled' })).client.eventExists('A', 'c', 'e'), false);
});

test('an event that is gone in Google is not a failure, and a missing calendar is named', async () => {
  const { client } = stub(() => ok({ error: {} }, 404), { calendarName: 'Assistant' });
  assert.equal(await client.updateEvent('A', 'c', 'e', event), false);
  await client.deleteEvent('A', 'c', 'e');
  assert.equal(await client.eventExists('A', 'c', 'e'), false);
  await assert.rejects(client.insertEvent('A', 'c', 'e', event), {
    kind: 'missing',
    message: 'The Assistant calendar was not found in Google. Disconnect and connect again',
  });
});

test('a refused sign-in asks to connect again, without showing any token', async () => {
  const refused = (error) => {
    assert.ok(error instanceof GoogleError);
    assert.equal(error.kind, 'auth');
    assert.ok(!error.message.includes('SECRET'));
    return true;
  };
  await assert.rejects(stub(() => ok({ error: 'invalid_grant' }, 400)).client.accessToken(config, 'SECRET'), refused);
  await assert.rejects(stub(() => ok({}, 401)).client.updateEvent('SECRET', 'c', 'e', event), refused);
});

test('an unreachable Google, a server error and an unreadable answer are told plainly', async () => {
  const down = stub(() => {
    throw new Error('ECONNRESET secret-detail');
  }).client;
  await assert.rejects(down.accessToken(config, 'R'), { message: 'Could not reach Google. Try again in a moment', kind: 'other' });
  await down.revoke('R');
  await assert.rejects(stub(() => ok({}, 500)).client.deleteEvent('A', 'c', 'e'), /status 500/);
  await assert.rejects(stub(() => new Response('<html>')).client.accessToken(config, 'R'), /cannot read/);
  await assert.rejects(stub(() => ok({})).client.exchangeCode(config, 'code'), /long-term access/);
});
