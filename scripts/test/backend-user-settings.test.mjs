// Tests the managed backend file templates/user-settings/backend/src/standard/user-settings.ts (#1327) against an
// in-memory fake of the pg pool and of Express's request and response.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SETTINGS,
  INVALID_MESSAGE,
  parseSettings,
  readSettings,
  saveSettings,
  settingsHandlers,
  USER_SETTINGS_SQL,
} from '../../templates/user-settings/backend/src/standard/user-settings.ts';

function fakeDb() {
  const rows = new Map();
  return {
    rows,
    async query(text, values = []) {
      if (text.startsWith('INSERT')) {
        rows.set(values[0], { time_zone: values[1], weight_unit: values[2], currency: values[3] });
        return { rows: [] };
      }
      const row = rows.get(values[0]);
      return { rows: row ? [row] : [] };
    },
  };
}

function reply() {
  const res = { status: 200, body: undefined };
  return Object.assign(res, {
    status(code) {
      res.code = code;
      return res;
    },
    json(body) {
      res.body = body;
      return res;
    },
  });
}

const mine = { timeZone: 'America/New_York', weightUnit: 'lb', currency: 'USD' };

test('the table SQL is safe to run twice and limits units and currency', () => {
  assert.match(USER_SETTINGS_SQL, /CREATE TABLE IF NOT EXISTS user_settings/);
  assert.match(USER_SETTINGS_SQL, /weight_unit IN \('kg', 'lb'\)/);
  assert.match(USER_SETTINGS_SQL, /\^\[A-Z\]\{3\}\$/);
});

test('parseSettings accepts real time zones, kg or lb and a 3-letter code, and nothing else', () => {
  assert.deepEqual(parseSettings(mine), mine);
  for (const bad of [
    null,
    'x',
    { ...mine, timeZone: 'Mars/Base' },
    { ...mine, timeZone: 42 },
    { ...mine, weightUnit: 'stone' },
    { ...mine, currency: 'usd' },
    { ...mine, currency: 'USDX' },
    { timeZone: mine.timeZone, weightUnit: 'kg' },
  ]) {
    assert.equal(parseSettings(bad), undefined, JSON.stringify(bad));
  }
});

test('a user with nothing saved gets the owner defaults; a saved user gets their own, each user apart', async () => {
  const db = fakeDb();
  assert.deepEqual(await readSettings(db, 'u1'), DEFAULT_SETTINGS);
  await saveSettings(db, 'u1', mine);
  assert.deepEqual(await readSettings(db, 'u1'), mine);
  assert.deepEqual(await readSettings(db, 'u2'), DEFAULT_SETTINGS);
});

test('GET says whether anything was saved (the first-run guide), PUT saves, bad input is 400, no user is 401', async () => {
  const db = fakeDb();
  const { get, put } = settingsHandlers(db);
  let res = reply();
  await get({ user: { id: 'u1' } }, res);
  assert.deepEqual(res.body, { settings: DEFAULT_SETTINGS, saved: false });
  res = reply();
  await put({ user: { id: 'u1' }, body: mine }, res);
  assert.deepEqual(res.body, { settings: mine, saved: true });
  res = reply();
  await get({ user: { id: 'u1' } }, res);
  assert.deepEqual(res.body, { settings: mine, saved: true });
  res = reply();
  await put({ user: { id: 'u1' }, body: { ...mine, currency: 'x' } }, res);
  assert.equal(res.code, 400);
  assert.equal(res.body.error, INVALID_MESSAGE);
  res = reply();
  await get({}, res);
  assert.equal(res.code, 401);
  res = reply();
  await put({ body: mine }, res);
  assert.equal(res.code, 401);
  assert.deepEqual(await readSettings(db, 'u1'), mine);
});
