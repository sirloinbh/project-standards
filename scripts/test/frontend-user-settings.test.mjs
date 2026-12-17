// Tests the managed file templates/user-settings/frontend/src/lib/user-settings.ts (#1327) with a fake fetch.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SETTINGS,
  displayWeight,
  formatMoney,
  formatWeight,
  getSettings,
  saveSettings,
  suggestSettings,
  todayIn,
  toKg,
} from '../../templates/user-settings/frontend/src/lib/user-settings.ts';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('getSettings reads the settings and the saved flag, and explains a failure', async () => {
  const fetchImpl = async (url, init) => {
    assert.equal(url, '/api/settings');
    assert.equal(init.credentials, 'same-origin');
    return json({ settings: DEFAULT_SETTINGS, saved: false });
  };
  assert.deepEqual(await getSettings(fetchImpl), { settings: DEFAULT_SETTINGS, saved: false });
  await assert.rejects(getSettings(async () => json({ error: 'Sign in first' }, 401)), /Sign in first/);
  await assert.rejects(getSettings(async () => new Response('oops', { status: 500 })), /could not be loaded/);
  await assert.rejects(getSettings(async () => { throw new TypeError('offline'); }), /Could not reach the server/);
});

test('saveSettings sends all three values with PUT and returns saved: true', async () => {
  let seen;
  const mine = { timeZone: 'America/New_York', weightUnit: 'lb', currency: 'USD' };
  const state = await saveSettings(mine, async (url, init) => { seen = { url, init }; return json({ settings: mine, saved: true }); });
  assert.equal(seen.init.method, 'PUT');
  assert.deepEqual(JSON.parse(seen.init.body), mine);
  assert.deepEqual(state, { settings: mine, saved: true });
  await assert.rejects(saveSettings(mine, async () => json({ error: 'Settings need a time zone' }, 400)), /Settings need a time zone/);
});

test('suggestSettings uses the browser time zone and the owner defaults for the rest', () => {
  const s = suggestSettings();
  assert.equal(s.weightUnit, 'kg');
  assert.equal(s.currency, 'KRW');
  assert.ok(typeof s.timeZone === 'string' && s.timeZone.length > 0);
});

test('weights convert between kg and lb and format with one decimal', () => {
  assert.equal(formatWeight(82.5, { weightUnit: 'kg' }), '82.5 kg');
  assert.equal(formatWeight(82.5, { weightUnit: 'lb' }), '181.9 lb');
  assert.equal(formatWeight(100, { weightUnit: 'kg' }), '100 kg');
  assert.ok(Math.abs(toKg(displayWeight(70, { weightUnit: 'lb' }), { weightUnit: 'lb' }) - 70) < 1e-9, 'round trip');
  assert.equal(toKg(150, { weightUnit: 'kg' }), 150);
});

test('money uses the user currency, and the date follows the user time zone', () => {
  assert.match(formatMoney(12000, { currency: 'KRW' }, 'en-US'), /12,000$/);
  assert.equal(formatMoney(12000, { currency: 'USD' }, 'en-US'), '$12,000.00');
  const instant = Date.UTC(2026, 11, 16, 20, 0, 0); // 05:00 on Dec 17 in Seoul, 15:00 on Dec 16 in New York
  assert.equal(todayIn({ timeZone: 'Asia/Seoul' }, instant), '2026-12-17');
  assert.equal(todayIn({ timeZone: 'America/New_York' }, instant), '2026-12-16');
});
