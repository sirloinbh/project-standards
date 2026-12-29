import assert from 'node:assert/strict';
import test from 'node:test';
import { loadAll } from '../lib/registry.mjs';
import { classifyChecks, groupWaves, requiredChecksOf, waitForChecks } from '../lib/sync-waves.mjs';
import { apply } from '../sync.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { data } = loadAll(root);
const SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const t = (name, wave) => ({ repo: `sirloinbh/${name}`, profile: 'utility', project: null, requiredChecks: ['ci'], ...(wave ? { wave } : {}) });
const run = (conclusion, status = 'completed', name = 'ci') => ({ name, status, conclusion });

// A fake world: every sync opens a PR; `checks[repo]` is the list of answers to the check-runs call, one per poll (the last one repeats).
function world({ checks = {}, failSync = [], keep = [], withdrawn = false, pulls = {} } = {}) {
  const synced = [];
  const comments = [];
  const polls = {};
  const makeClient = (token) => async (method, p, body) => {
    if (checks.forbidden && /check-runs/.test(p)) throw new Error(`GitHub API GET ${p} failed: 403 Resource not accessible by integration`);
    const m = /^\/repos\/([^/]+\/[^/]+)\/commits\/.+\/check-runs/.exec(p);
    if (m) {
      const answers = checks[m[1]] ?? [[run('success')]];
      const i = polls[m[1]] = (polls[m[1]] ?? -1) + 1;
      return { check_runs: answers[Math.min(i, answers.length - 1)] };
    }
    // `pulls[repo]` is the list of answers to the PR call, one per poll like `checks`; without it the PR stays open.
    const pull = /^\/repos\/([^/]+\/[^/]+)\/pulls\/7$/.exec(p);
    if (pull) return (pulls[pull[1]]?.length > 1 ? pulls[pull[1]].shift() : pulls[pull[1]]?.[0]) ?? { state: 'open', merged: false };
    if (method === 'POST' && /\/issues\/\d+\/comments$/.test(p)) comments.push(body.body);
    return null;
  };
  const syncTargetFn = async ({ target }) => {
    if (failSync.includes(target.repo)) throw new Error('boom');
    synced.push(target.repo);
    if (keep.includes(target.repo)) return { status: 'kept', withdrawn, pr: `https://x/${target.repo}`, branch: 'chore/standards-sync-abc', changes: [], deletions: [] };
    return { status: 'opened', pr: `https://x/${target.repo}`, number: 7, branch: 'chore/standards-sync-abc', sha: 'abc', changes: [], deletions: [] };
  };
  return { synced, comments, polls, makeClient, syncTargetFn };
}

const base = (w, targets, extra = {}) => ({
  data, targets, centralSha: SHA, getToken: async (r) => r, makeClient: w.makeClient, syncTargetFn: w.syncTargetFn, labels: [], log: () => {},
  sleep: async () => {}, centralPr: () => 42, wait: { pollMs: 10, timeoutMs: 1000, noChecksGraceMs: 0 }, ...extra,
});
// labels sync needs a repo labels list; the fake returns null, so stub the label step through an empty label list.

test('groupWaves orders by wave and puts targets without a wave last', () => {
  const groups = groupWaves([t('c'), t('a', 1), t('b', 2), t('d', 1)]);
  assert.deepEqual(groups.map((g) => [g.label, g.targets.map((x) => x.repo.split('/')[1])]), [['1', ['a', 'd']], ['2', ['b']], ['last', ['c']]]);
});

test('the config puts workout-memo, design-system and file-control in wave 1 and the infra repo last', () => {
  const first = groupWaves(data.sync.targets);
  assert.deepEqual(first[0].targets.map((x) => x.repo), ['sirloinbh/workout-memo', 'sirloinbh/design-system', 'sirloinbh/file-control']);
  assert.ok(first.at(-1).targets.some((x) => x.profile === 'infra'));
});

test('classifyChecks', () => {
  assert.equal(classifyChecks([]), 'none');
  assert.equal(classifyChecks([run('success'), run(null, 'in_progress')]), 'pending');
  assert.equal(classifyChecks([run('success'), run('skipped')]), 'green');
  assert.equal(classifyChecks([run('failure'), run(null, 'in_progress')]), 'red');
});

test('classifyChecks needs a success of every required job, by its job name', () => {
  const verify = run('success', 'completed', 'ci / verify');
  assert.equal(classifyChecks([], ['verify']), 'pending');
  assert.equal(classifyChecks([run('skipped', 'completed', 'auto-merge')], ['verify']), 'pending', 'only the skipped Dependabot job');
  assert.equal(classifyChecks([verify, run('skipped', 'completed', 'ci / docker-build')], ['verify', 'docker-build']), 'pending');
  assert.equal(classifyChecks([verify, run('success', 'completed', 'docker-build'), run('skipped', 'completed', 'ci / e2e')], ['verify', 'docker-build']), 'green');
  assert.equal(classifyChecks([run('success', 'completed', 'test (node 22)'), run('success', 'completed', 'test (node 24)')], ['test']), 'green');
  assert.equal(classifyChecks([verify, run('success', 'completed', 'ci / verify-docs')], ['verify', 'docker-build']), 'pending');
});

test('every sync target has required checks or a noCi mark', () => {
  for (const target of data.sync.targets) assert.ok(requiredChecksOf(data.sync, target) === null || requiredChecksOf(data.sync, target).length, target.repo);
  assert.equal(requiredChecksOf(data.sync, { repo: 'o/r', profile: 'utility', noCi: true }), null);
  assert.throws(() => requiredChecksOf(data.sync, { repo: 'o/r', profile: 'utility' }), /no requiredChecks/);
});

// Polls a fake repo until the wait ends; `answers` maps a part of the path to the answer.
async function wait(required, answers) {
  let now = 0;
  const api = async (_, p) => Object.entries(answers).find(([part]) => p.includes(part))?.[1] ?? null;
  return waitForChecks({ api, repo: 'o/r', sha: 'abc', required, sleep: async (ms) => { now += ms; }, now: () => now, deadline: 1000, pollMs: 300, noChecksGraceMs: 0 });
}

test('a repo with CI is not green with only a skipped check, or with no check at all', async () => {
  const skipped = await wait(['verify'], { 'check-runs': { check_runs: [run('skipped', 'completed', 'auto-merge')] } });
  assert.deepEqual(skipped, { state: 'timeout', detail: 'required check(s) without a success: verify' });
  assert.equal((await wait(['verify'], { 'check-runs': { check_runs: [] } })).state, 'timeout');
});

test('a repo marked noCi is green without a check', async () => {
  assert.deepEqual(await wait(null, { 'check-runs': { check_runs: [] } }), { state: 'green', detail: 'no checks' });
});

test('a workflow that failed to start is red', async () => {
  const answers = { 'check-runs': { check_runs: [] }, 'actions/runs?head_sha=abc&event=pull_request': { workflow_runs: [{ name: 'ci', conclusion: 'startup_failure' }] } };
  assert.deepEqual(await wait(['verify'], answers), { state: 'red', detail: 'the workflow ci failed to start' });
});

test('wave 2 is held when a wave-1 sync PR shows only a skipped check', async () => {
  const w = world({ checks: { 'sirloinbh/a': [[run('skipped', 'completed', 'auto-merge')]] } });
  await apply(base(w, [t('a', 1), t('b', 2)], { wait: { pollMs: 10, timeoutMs: 0, noChecksGraceMs: 0 } }));
  assert.deepEqual(w.synced, ['sirloinbh/a']);
  assert.match(w.comments[0], /without a success: ci/);
});

test('wave 2 is synced when every wave-1 sync PR passes CI', async () => {
  const w = world({ checks: { 'sirloinbh/a': [[run(null, 'in_progress')], [run('success')]] } });
  const results = await apply(base(w, [t('b', 2), t('a', 1)]));
  assert.deepEqual(w.synced, ['sirloinbh/a', 'sirloinbh/b']);
  assert.equal(results.find((r) => r.target === 'sirloinbh/a').checks, 'green');
  assert.equal(w.comments.length, 0);
});

test('wave 2 is not synced when a wave-1 sync PR fails CI; the central PR gets a comment', async () => {
  const w = world({ checks: { 'sirloinbh/a': [[run('failure')]] } });
  const results = await apply(base(w, [t('a', 1), t('b', 2), t('c')]));
  assert.deepEqual(w.synced, ['sirloinbh/a']);
  assert.deepEqual(results.filter((r) => r.status === 'held').map((r) => r.target), ['sirloinbh/b', 'sirloinbh/c']);
  assert.ok(results.some((r) => r.target === 'waves' && r.status === 'failed'));
  assert.equal(w.comments.length, 1);
  assert.match(w.comments[0], /held/);
});

test('a wave that stays pending past the timeout holds the later waves', async () => {
  const w = world({ checks: { 'sirloinbh/a': [[run(null, 'in_progress')]] } });
  let now = 0;
  const realNow = Date.now;
  Date.now = () => now;
  try {
    const results = await apply(base(w, [t('a', 1), t('b', 2)], { sleep: async (ms) => { now += ms; }, wait: { pollMs: 400, timeoutMs: 1000, noChecksGraceMs: 0 } }));
    assert.deepEqual(w.synced, ['sirloinbh/a']);
    assert.match(results.at(-1).error, /timeout/);
  } finally {
    Date.now = realNow;
  }
});

test('a wave-1 sync error holds the later waves', async () => {
  const w = world({ failSync: ['sirloinbh/a'] });
  await apply(base(w, [t('a', 1), t('b', 2)]));
  assert.deepEqual(w.synced, []);
});

test('a wave-1 sync PR kept because of a direct commit holds the later waves and is named (#1781)', async () => {
  const w = world({ keep: ['sirloinbh/a'] });
  const logs = [];
  const results = await apply(base(w, [t('a', 1), t('d', 1), t('b', 2), t('c')], { log: (l) => logs.push(l) }));
  assert.deepEqual(w.synced, ['sirloinbh/a', 'sirloinbh/d']);
  assert.deepEqual(results.filter((r) => r.status === 'held').map((r) => r.target), ['sirloinbh/b', 'sirloinbh/c']);
  for (const text of [w.comments[0], logs.find((l) => l.startsWith('::warning::Sync stopped'))]) assert.match(text, /sirloinbh\/a \(not verified: .*merge it first: https:\/\/x\/sirloinbh\/a\)/);
});

test('a kept PR in the last wave or with all_waves holds nothing', async () => {
  for (const [targets, extra] of [[[t('b', 1), t('a')], {}], [[t('a', 1), t('b', 2)], { allWaves: true }]]) {
    const w = world({ keep: ['sirloinbh/a'] });
    const results = await apply(base(w, targets, extra));
    assert.equal(w.synced.length, 2);
    assert.ok(!results.some((r) => r.status === 'held' || r.status === 'failed'));
  }
});

test('a kept PR whose change was withdrawn does not hold the later waves (#1808)', async () => {
  const w = world({ keep: ['sirloinbh/a'], withdrawn: true });
  await apply(base(w, [t('a', 1), t('b', 2)]));
  assert.deepEqual(w.synced, ['sirloinbh/a', 'sirloinbh/b']);
});

test('a sync PR merged during the wait counts as green, although its branch is gone (#1860)', async () => {
  const open = { state: 'open', merged: false };
  const w = world({ checks: { 'sirloinbh/a': [[run(null, 'in_progress')], [run('cancelled')]] }, pulls: { 'sirloinbh/a': [open, { state: 'closed', merged: true }] } });
  const paths = [];
  const makeClient = (token) => async (method, p, body) => {
    paths.push(p);
    // What GitHub answers for a branch that the merge deleted.
    if (p.includes('/commits/chore/')) throw new Error(`GitHub API GET ${p} failed: 422 No commit found for SHA`);
    return w.makeClient(token)(method, p, body);
  };
  const results = await apply(base({ ...w, makeClient }, [t('a', 1), t('b', 2)]));
  assert.deepEqual(w.synced, ['sirloinbh/a', 'sirloinbh/b']);
  assert.equal(results.find((r) => r.target === 'sirloinbh/a').checks, 'green');
  assert.ok(paths.includes('/repos/sirloinbh/a/commits/abc/check-runs?per_page=100'), 'reads the commit, not the branch');
});

test('a sync PR closed without a merge holds the later waves, also with green checks', async () => {
  const w = world({ pulls: { 'sirloinbh/a': [{ state: 'closed', merged: false }] } });
  await apply(base(w, [t('a', 1), t('b', 2)]));
  assert.deepEqual(w.synced, ['sirloinbh/a']);
  assert.match(w.comments[0], /closed without merging/);
});

test('all_waves syncs everything at once without reading checks', async () => {
  const w = world({ checks: { 'sirloinbh/a': [[run('failure')]] } });
  await apply(base(w, [t('a', 1), t('b', 2), t('c')], { allWaves: true }));
  assert.deepEqual(w.synced, ['sirloinbh/a', 'sirloinbh/b', 'sirloinbh/c']);
  assert.deepEqual(w.polls, {});
});

test('waitForChecks times out when a PR never shows a check and the grace is longer than the deadline', async () => {
  let now = 0;
  const out = await waitForChecks({ api: async () => ({ check_runs: [] }), repo: 'o/r', sha: 'abc', required: null, sleep: async (ms) => { now += ms; }, now: () => now, deadline: 1000, pollMs: 300, noChecksGraceMs: 5000 });
  assert.equal(out.state, 'timeout');
});

test('without the Checks: Read permission the next wave still syncs, with a warning', async () => {
  const w = world({ checks: { forbidden: true } });
  const logs = [];
  const results = await apply(base(w, [t('a', 1), t('b', 2)], { log: (l) => logs.push(l) }));
  assert.deepEqual(w.synced, ['sirloinbh/a', 'sirloinbh/b']);
  assert.equal(results.find((r) => r.target === 'sirloinbh/a').checks, 'unverified');
  assert.ok(logs.some((l) => l.startsWith('::warning::') && /Checks: Read/.test(l)));
});
