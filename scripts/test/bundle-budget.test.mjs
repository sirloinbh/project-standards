// Tests for scripts/bundle-budget.mjs (#1342): finding the entry chunk, sizes, and the budget message.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { entryScript, measure, overBudget, summaryTable } from '../bundle-budget.mjs';
import { loadAll } from '../lib/registry.mjs';
import { planTarget } from '../lib/sync-plan.mjs';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bundle-budget.mjs');

/** A built dist with an entry chunk and one lazy chunk; random bytes do not compress, so sizes are predictable. */
const fixture = (entryBytes, lazyBytes) => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-budget-'));
  fs.mkdirSync(path.join(dist, 'assets'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<html><head><script type="module" crossorigin src="/assets/index-abc.js"></script></head></html>');
  fs.writeFileSync(path.join(dist, 'assets/index-abc.js'), crypto.randomBytes(entryBytes).toString('base64'));
  fs.writeFileSync(path.join(dist, 'assets/page-def.js'), crypto.randomBytes(lazyBytes).toString('base64'));
  return dist;
};

test('the entry chunk is the module script of index.html', () => {
  assert.equal(entryScript('<script type="module" crossorigin src="/assets/index-abc.js"></script>'), 'assets/index-abc.js');
  assert.equal(entryScript('<script src="/a.js"></script>'), null);
});

test('measure sums every chunk and sizes the entry alone', () => {
  const { entry, entryKb, totalKb } = measure(fixture(30_000, 60_000));
  assert.equal(entry, 'assets/index-abc.js');
  assert.ok(entryKb > 25 && entryKb < 45, `entry ${entryKb}`);
  assert.ok(totalKb > entryKb * 2, `total ${totalKb}`);
});

test('a size over a budget is a problem and a budget of 0 is not checked', () => {
  const sizes = { entryKb: 120, totalKb: 300 };
  assert.deepEqual(overBudget(sizes, { entryBudget: 120, totalBudget: 300 }), []);
  assert.match(overBudget(sizes, { entryBudget: 100 })[0], /entry chunk is 120 KiB gzip, over its budget of 100 KiB/);
  assert.match(overBudget(sizes, { totalBudget: 200 })[0], /JavaScript total is 300 KiB/);
  assert.deepEqual(overBudget(sizes, {}), []);
  assert.match(summaryTable(sizes, { entryBudget: 150 }), /\| Entry chunk \| 120 KiB \| 150 KiB \|/);
});

test('the command line fails a PR that adds a large import to the entry with the budget message', () => {
  const dist = fixture(200_000, 1000);
  const run = (kb) => spawnSync(process.execPath, [script, '--dist', dist, '--entry-kb', kb], { encoding: 'utf8' });
  const over = run('50');
  assert.equal(over.status, 1);
  assert.match(over.stdout, /::error title=Bundle budget::the entry chunk is .* over its budget of 50 KiB/);
  assert.match(over.stdout, /route-level code splitting/);
  assert.equal(run('500').status, 0);
  assert.equal(run('0').status, 0);
});

test('the registry budgets and the coverage floor reach the app ci.yml, and are 0 when an app sets none (news-digest) (#1338, #1342)', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const { data } = loadAll(root);
  const render = (project) => planTarget({ root, data, target: data.sync.targets.find((t) => t.project === project), centralSha: 'a'.repeat(40) }).files.find((f) => f.path === '.github/workflows/ci.yml').content;
  assert.match(render('news-digest'), /coverage-floor: 0\n/);
  assert.match(render('news-digest'), /entry-budget-kb: 0\n\s+total-budget-kb: 0\n/);
  assert.match(render('workout-memo'), /ENTRY_BUDGET_KB: 249\n\s+TOTAL_BUDGET_KB: 507\n/);
  const set = structuredClone(data);
  Object.assign(set.projects.projects.find((p) => p.name === 'workout-memo').features, { coverageFloor: 60, bundleBudget: { entryKb: 120, totalKb: 400 } });
  const withBudgets = planTarget({ root, data: set, target: set.sync.targets.find((t) => t.project === 'workout-memo'), centralSha: 'a'.repeat(40) }).files.find((f) => f.path === '.github/workflows/ci.yml').content;
  assert.match(withBudgets, /ENTRY_BUDGET_KB: 120\n\s+TOTAL_BUDGET_KB: 400\n/);
  assert.match(withBudgets, /COVERAGE_FLOOR: 60\n/);
});
