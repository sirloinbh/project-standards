// Tests for scripts/coverage-command.mjs (#1470): the coverage flag goes right after --test, never after the file globs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { withCoverage } from '../coverage-command.mjs';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../coverage-command.mjs');

test('the flag goes right after --test, for each test script the apps use', () => {
  assert.equal(withCoverage('tsx --test test/*.test.ts'), 'tsx --test --experimental-test-coverage test/*.test.ts');
  assert.equal(withCoverage('tsx --test --test-concurrency=4 test/*.test.ts'), 'tsx --test --experimental-test-coverage --test-concurrency=4 test/*.test.ts');
  assert.equal(withCoverage('node --import tsx --test test/*.test.ts'), 'node --import tsx --test --experimental-test-coverage test/*.test.ts');
});

test('a script that already has the flag stays, and one without --test gives null', () => {
  assert.equal(withCoverage('tsx --test --experimental-test-coverage test/*.test.ts'), 'tsx --test --experimental-test-coverage test/*.test.ts');
  assert.equal(withCoverage('vitest run'), null);
  assert.equal(withCoverage('tsx --testing x'), null, '--testing is not --test');
  assert.equal(withCoverage(undefined), null);
});

test('the command line prints the command, and exits 1 with a message when the script cannot take the flag', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'coverage-command-'));
  const file = path.join(dir, 'package.json');
  fs.writeFileSync(file, JSON.stringify({ scripts: { test: 'tsx --test test/*.test.ts' } }));
  const ok = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout.trim(), 'tsx --test --experimental-test-coverage test/*.test.ts');
  fs.writeFileSync(file, JSON.stringify({ scripts: { test: 'vitest run' } }));
  const bad = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /no test script with --test/);
});
