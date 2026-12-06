import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

import { FIXTURES } from '../scaffold-lint-fixtures.mjs';

// The fixtures run through real ESLint in the scaffold-tests CI job (#1346, #1406); this repository installs no ESLint, so
// here only their shape and the CI wiring are checked.
test('the lint fixtures cover the icon rule, both boundary groups and the allowed imports, each in its own file', () => {
  const files = FIXTURES.map((f) => f.file);
  assert.equal(new Set(files).size, files.length);
  assert.ok(FIXTURES.some((f) => f.fails && /EditIcon/.test(String(f.fails))), 'a forbidden icon import');
  assert.ok(FIXTURES.some((f) => f.file.startsWith('backend/src/routes/') && f.fails), 'a route importing a route');
  assert.ok(FIXTURES.some((f) => f.file.startsWith('backend/src/jobs/') && f.fails), 'a non-HTTP caller importing a route');
  assert.ok(FIXTURES.some((f) => f.file.startsWith('frontend/src/journal/') && f.fails), 'a feature importing internals');
  assert.ok(FIXTURES.filter((f) => f.fails === null).length >= 3, 'allowed imports must pass');
});

test('the scaffold-tests job turns boundaries on and runs the fixtures', () => {
  const ci = fs.readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8');
  assert.match(ci, /boundaries: false\/boundaries: true/);
  assert.match(ci, /node scripts\/scaffold-lint-fixtures\.mjs "\$RUNNER_TEMP\/scaffold"/);
});
