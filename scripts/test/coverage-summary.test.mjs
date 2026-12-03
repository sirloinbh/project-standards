// Tests for scripts/coverage-summary.mjs (#1338): parsing both report formats and the floor.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { judge, parseNodeCoverage, parseVitestCoverage, summaryRow } from '../coverage-summary.mjs';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../coverage-summary.mjs');
const NODE_REPORT = `ℹ start of coverage report
ℹ ----------------------------------------------------------
ℹ file         | line % | branch % | funcs % | uncovered lines
ℹ ----------------------------------------------------------
ℹ src/a.ts     |  80.00 |    50.00 |  100.00 | 4-5
ℹ ----------------------------------------------------------
ℹ all files    |  92.31 |    85.71 |   90.00 |
ℹ ----------------------------------------------------------
ℹ end of coverage report`;

test('the node:test report gives the totals of the all-files row', () => {
  assert.deepEqual(parseNodeCoverage(NODE_REPORT), { lines: 92.31, branches: 85.71, functions: 90 });
  assert.equal(parseNodeCoverage('no table here'), null);
});

test('the Vitest json summary gives the totals', () => {
  const text = JSON.stringify({ total: { lines: { pct: 71.5 }, branches: { pct: 60 }, functions: { pct: 80 } } });
  assert.deepEqual(parseVitestCoverage(text), { lines: 71.5, branches: 60, functions: 80 });
  assert.equal(parseVitestCoverage('{}'), null);
});

test('coverage below the floor fails, at or above passes, and a floor of 0 never fails', () => {
  const totals = { lines: 70, branches: 50, functions: 60 };
  assert.equal(judge({ label: 'backend', totals, floor: 71 }).ok, false);
  assert.match(judge({ label: 'backend', totals, floor: 71 }).message, /below the floor of 71%/);
  assert.equal(judge({ label: 'backend', totals, floor: 70 }).ok, true);
  assert.equal(judge({ label: 'backend', totals, floor: 0 }).ok, true);
  assert.equal(judge({ label: 'backend', totals: null, floor: 0 }).ok, true);
  assert.equal(judge({ label: 'backend', totals: null, floor: 50 }).ok, false);
});

test('the summary row names the numbers', () => {
  assert.equal(summaryRow({ label: 'backend', totals: { lines: 1, branches: 2, functions: 3 }, ok: true }), '| backend | 1% | 2% | 3% | pass |');
  assert.match(summaryRow({ label: 'frontend', totals: null, ok: true }), /no numbers/);
});

test('the command line fails a run below the floor and passes without one', () => {
  const run = (floor) => spawnSync(process.execPath, [script, '--label', 'backend', '--floor', floor], { input: NODE_REPORT, encoding: 'utf8' });
  const low = run('95');
  assert.equal(low.status, 1);
  assert.match(low.stdout, /::error title=Test coverage::backend: lines 92.31%/);
  const ok = run('0');
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /backend: lines 92.31%, branches 85.71%, functions 90%/);
});
