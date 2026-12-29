import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { remoteStatuses } from '../compliance.mjs';
import { centralCell, renderCompliance } from '../lib/compliance.mjs';
import { countItems } from '../lib/ops.mjs';
import { isStalePending, isStaleSyncPr, pendingChanges, syncPending } from '../lib/sync-age.mjs';
import { fakeRepo } from './fake-github.mjs';

const file = (sha256, source) => ({ mode: 'full', sha256, source });
const NOW = new Date('2026-12-29T00:00:00Z');

/** A central repo with one commit per entry: [{ date, files }]. Returns { root, shas }. */
function centralRepo(t, commits) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-age-1828-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = (args, date) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date } });
  git(['init', '--quiet']);
  const shas = commits.map(({ date, files }) => {
    for (const [name, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), text);
    }
    git(['add', '.'], date);
    git(['commit', '--quiet', '-m', 'x'], date);
    return git(['rev-parse', 'HEAD']).trim();
  });
  return { root, shas };
}

test('pending changes are the files and values a sync would write, not the central commit itself', () => {
  const synced = { centralSha: 'old', files: { a: file('1', 'templates/a'), b: file('1', 'templates/b') }, packages: { p: '1.0.0' } };
  assert.deepEqual(pendingChanges(synced, { ...synced, centralSha: 'new' }), { paths: [], sources: [] });
  const planned = { centralSha: 'new', files: { a: file('2', 'templates/a'), c: file('1', 'templates/c') }, packages: { p: '1.1.0' } };
  assert.deepEqual(pendingChanges(synced, planned), { paths: ['a', 'b', 'c', 'packages'], sources: ['templates/a', 'templates/b', 'templates/c'] });
});

test('the age counts from the oldest central commit that changed a waiting file', (t) => {
  const { root, shas } = centralRepo(t, [
    { date: '2026-12-10T00:00:00Z', files: { 'templates/a': '1' } },
    { date: '2026-12-12T00:00:00Z', files: { 'docs/x.md': 'unrelated' } },
    { date: '2026-12-20T00:00:00Z', files: { 'templates/a': '2' } },
    { date: '2026-12-28T00:00:00Z', files: { 'templates/a': '3', 'versions.json': '{}' } },
  ]);
  const manifest = { centralSha: shas[0], files: { a: file('1', 'templates/a') } };
  const run = (planned, from = shas[0]) => syncPending({ root, manifest: { ...manifest, centralSha: from }, planned, centralSha: shas.at(-1), now: NOW });
  assert.deepEqual(run({ files: { a: file('3', 'templates/a') } }), { count: 1, days: 9 });
  assert.equal(run({ files: { a: file('1', 'templates/a') } }), null, 'central commits that do not change the repo do not count');
  // The template of the file did not change, only a version it is rendered with.
  assert.deepEqual(run({ files: { a: file('9', 'templates/b') } }, shas[2]), { count: 1, days: 1 });
  assert.deepEqual(run({ files: { a: file('3', 'templates/a') } }, 'f'.repeat(40)), { count: 1, days: null }, 'an unknown commit leaves the age unknown');
});

const status = (over) => ({ repo: 'o/a', profile: 'service', wave: null, synced: true, centralSha: '9c3240dedc40', problems: [], packages: [], env: [], envProblems: [], korean: null, syncPr: null, ...over });

test('a repo three days behind, or with a sync PR open for three days, is a warning in the report', () => {
  assert.equal(isStalePending({ count: 1, days: 2 }), false);
  assert.equal(isStalePending({ count: 1, days: 3 }), true);
  assert.equal(isStalePending({ count: 1, days: null }), true);
  assert.equal(isStalePending(null), false);
  assert.equal(isStaleSyncPr({ ageDays: 3 }), true);
  assert.equal(isStaleSyncPr(null), false);
  assert.equal(centralCell(status({ pending: { count: 4, days: 3 } })), '`9c3240d` △ 3 days behind');
  assert.equal(centralCell(status({ pending: { count: 4, days: 2 } })), '`9c3240d`');
  assert.equal(centralCell(status({ pendingError: 'x' })), '`9c3240d` (waiting changes unknown)');

  const syncPr = { number: 5, url: 'https://github.com/o/b/pull/5', ageDays: 4, checks: 'red' };
  const all = [status({ pending: { count: 4, days: 12 } }), status({ repo: 'o/b', pending: { count: 1, days: 1 }, syncPr }), status({ repo: 'o/c', pending: { count: 1, days: 1 }, syncPr: { ...syncPr, ageDays: 1 } })];
  const report = renderCompliance(all, { generatedAt: 'x', centralSha: 'abcdef1234567' });
  assert.match(report, /\| `9c3240d` △ 12 days behind \|/);
  assert.match(report, /\[#5\]\(\S+\) △ 4 days old, CI red \|/);
  assert.match(report, /## Waiting for a sync[\s\S]*- △ o\/a: 4 managed file\(s\).*no open sync PR\n- △ o\/b: .*open for 4 days\n/);
  assert.doesNotMatch(report, /- △ o\/c/);
  assert.equal(countItems(all).warn, 2);
});

test('the run asks per repo what waits, and a failed plan blanks only that value', async () => {
  const manifest = { centralSha: 'old', files: {}, packages: {} };
  const data = { projects: { projects: [] }, sync: { targets: [{ repo: 'o/a', profile: 'service', project: null }, { repo: 'o/b', profile: 'service', project: null }] } };
  const repos = Object.fromEntries(['o/a', 'o/b'].map((name) => [name, fakeRepo(name, { '.standards/manifest.json': JSON.stringify(manifest) })]));
  const pendingOf = (target, found) => {
    if (target.repo === 'o/b') throw new Error('no plan');
    return { count: 1, days: found.centralSha === 'old' ? 5 : 0 };
  };
  const [a, b] = await remoteStatuses({ data, getClient: async (repo) => repos[repo].api, now: NOW, pendingOf });
  assert.deepEqual(a.pending, { count: 1, days: 5 });
  assert.equal(b.pendingError, 'no plan');
  assert.equal(b.unknown, undefined);
});
