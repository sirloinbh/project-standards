// Tests the managed backend file templates/app/backend/src/standard/health.ts (#1621). Node runs it directly by
// stripping the types; the file imports nothing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { appCommit, healthBody } from '../../templates/app/backend/src/standard/health.ts';

test('appCommit returns a short or full git hash, lower-cased', () => {
  assert.equal(appCommit({ APP_COMMIT: 'a1b2c3d4e5f6' }), 'a1b2c3d4e5f6');
  assert.equal(appCommit({ APP_COMMIT: ' A1B2C3D4E5F6\n' }), 'a1b2c3d4e5f6');
  assert.equal(appCommit({ APP_COMMIT: 'a'.repeat(40) }), 'a'.repeat(40));
});

test('appCommit is null when it is unset or not a git hash', () => {
  for (const value of [undefined, '', 'none', 'latest', 'abc123', 'g1b2c3d4e5f6', 'a'.repeat(41), 'https://x.test/?a1b2c3d']) {
    assert.equal(appCommit({ APP_COMMIT: value }), null, String(value));
  }
  assert.equal(appCommit({}), null);
});

test('healthBody answers ok with the commit', () => {
  assert.deepEqual(healthBody({ APP_COMMIT: 'a1b2c3d4e5f6' }), { status: 'ok', commit: 'a1b2c3d4e5f6' });
  assert.deepEqual(healthBody({}), { status: 'ok', commit: null });
});
