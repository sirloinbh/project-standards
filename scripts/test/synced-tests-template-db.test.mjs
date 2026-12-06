// The managed backend tests must never connect to TEST_DATABASE_URL itself (#1287). It is the template the app's
// testDatabase() clones with CREATE DATABASE ... TEMPLATE, which PostgreSQL refuses while any session is connected.
// A test may read the variable only to skip itself or to derive another URL (a new database or the maintenance one).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../templates/app/backend/test');
const files = fs.readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('.ts'));

test('there are managed backend tests to check', () => {
  assert.ok(files.length > 0);
});

for (const file of files) {
  test(`${file} does not connect to TEST_DATABASE_URL itself`, () => {
    const text = fs.readFileSync(path.join(dir, String(file)), 'utf8');
    const direct = text
      .split(/\r?\n/)
      .map((line, i) => ({ line, n: i + 1 }))
      .filter(({ line }) => /connectionString:\s*process\.env(?:\.TEST_DATABASE_URL|\['TEST_DATABASE_URL'\])/.test(line));
    assert.deepEqual(
      direct.map((d) => `${file}:${d.n}`),
      [],
      'Use testDatabase() or a database of its own instead of a pool on the template database.',
    );
  });
}
