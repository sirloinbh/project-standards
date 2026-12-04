// Tests for scripts/migration-order.mjs: a pull request that adds a migration sorting before the newest one on main fails (dev-career-portfolio, 2026-12-04).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { orderErrors } from '../migration-order.mjs';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migration-order.mjs');

test('a new file after the newest one passes, and one before it fails with a message that names both', () => {
  assert.deepEqual(orderErrors(['001_a.sql', '022_forms.sql'], ['023_new.sql']), []);
  assert.deepEqual(orderErrors([], ['001_a.sql']), [], 'the first migration has nothing to sort before');
  assert.deepEqual(orderErrors(['001_a.sql', '022_forms.sql'], []), []);
  const errors = orderErrors(['001_a.sql', '022_forms.sql'], ['020_education.sql', '023_ok.sql']);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^020_education\.sql sorts before 022_forms\.sql, the newest migration on main\. Rename it/);
});

// A repository shaped like the merge commit CI checks out: HEAD^1 is main, HEAD adds the pull request's files.
function mergeCommit(mainFiles, prFiles) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migration-order-'));
  const git = (...args) => {
    const run = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  };
  const write = (names) => {
    fs.mkdirSync(path.join(dir, 'database/migrations'), { recursive: true });
    for (const name of names) fs.writeFileSync(path.join(dir, 'database/migrations', name), `-- ${name}\n`);
  };
  git('init', '-q');
  write(mainFiles);
  git('add', '-A');
  git('commit', '-q', '-m', 'main');
  write(prFiles);
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', 'pull request');
  return dir;
}
const run = (dir, ...args) => spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });

test('on a merge commit, a file that sorts before main fails with an error annotation and exit 1', () => {
  const result = run(mergeCommit(['001_a.sql', '022_forms.sql'], ['020_education.sql']));
  assert.equal(result.status, 1);
  assert.match(result.stdout, /::error title=Migration order::020_education\.sql sorts before 022_forms\.sql/);
  assert.match(result.stdout, /1 error\(s\)/);
});

test('on a merge commit, a file after main passes, and a pull request without migrations passes', () => {
  assert.equal(run(mergeCommit(['001_a.sql', '022_forms.sql'], ['023_education.sql'])).status, 0);
  const none = mergeCommit(['001_a.sql'], []);
  const result = run(none);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /0 new file\(s\)/);
});

test('without a parent commit the check is skipped, not failed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migration-order-'));
  spawnSync('git', ['init', '-q'], { cwd: dir });
  const result = run(dir);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /skipped/);
});
