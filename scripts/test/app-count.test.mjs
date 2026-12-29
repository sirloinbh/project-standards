import assert from 'node:assert/strict';
import test from 'node:test';
import { appCountErrors } from '../lib/app-count.mjs';

test('a count that differs from the registry is reported with its file and line', () => {
  const errors = appCountErrors({ 'AGENTS.md': 'Intro\nIt has 8 apps.', 'rule.md': 'The other 7 apps wait. Eight apps run.' }, 12);
  assert.equal(errors.length, 3);
  assert.match(errors[0], /^AGENTS\.md:2: "8 apps", but the registry has 12 active apps/);
});

test('the right count, no count, and other numbers pass', () => {
  assert.deepEqual(appCountErrors({ 'README.md': 'All 12 apps, twelve apps, the apps in the registry, port 8101, 4 services' }, 12), []);
});
