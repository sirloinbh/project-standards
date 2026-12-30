// A design-system release is checked against every app before the pin moves (#1178).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { appMatrix, appSteps, checkApp, cloneEnv, KNIP_ENV, makeClone, pinChanged, PRIVATE_APPS, scrub, summary, takeCloneToken, verifyRelease } from '../release-app-check.mjs';
import { loadAll } from '../lib/registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { data } = loadAll(root);
const SHA = 'a'.repeat(40);
const versions = (pin) => JSON.stringify({ 'design-system': pin });

test('only a pin that gets a version and differs from the base starts the check', () => {
  const none = { repo: 'sirloinbh/design-system', version: null, sha: null };
  const one = { repo: 'sirloinbh/design-system', version: '1.0.0', sha: SHA };
  assert.equal(pinChanged(versions(none), versions(one)), true);
  assert.equal(pinChanged(versions(one), versions(one)), false);
  assert.equal(pinChanged(versions(one), versions({ ...one, version: '1.1.0', sha: 'b'.repeat(40) })), true);
  assert.equal(pinChanged(versions(one), versions(none)), false);
  assert.equal(pinChanged('{}', versions(one)), true);
});

test('the matrix lists the 12 apps with their repositories', () => {
  const matrix = appMatrix(data);
  assert.equal(matrix.length, 12);
  assert.deepEqual(matrix[0], { app: 'workout-memo', repo: 'sirloinbh/workout-memo' });
});

test('the pinned commit needs a green design-system check', async () => {
  const pin = { repo: 'sirloinbh/design-system', version: '1.0.0', sha: SHA };
  const answer = (runs, ok = true, status = 200) => async () => ({ ok, status, json: async () => ({ check_runs: runs }) });
  assert.deepEqual(await verifyRelease({ pin, fetchImpl: answer([{ name: 'check', conclusion: 'success' }]) }), []);
  assert.match((await verifyRelease({ pin, fetchImpl: answer([{ name: 'check', conclusion: 'failure' }]) }))[0], /is failure/);
  assert.match((await verifyRelease({ pin, fetchImpl: answer([{ name: 'check', conclusion: null, status: 'in_progress' }]) }))[0], /is in_progress/);
  assert.match((await verifyRelease({ pin, fetchImpl: answer([]) }))[0], /has no `check` run/);
  assert.match((await verifyRelease({ pin, fetchImpl: answer([], false, 404) }))[0], /404/);
  assert.match((await verifyRelease({ pin: { ...pin, version: null }, fetchImpl: answer([]) }))[0], /no version/);
});

test('the check read sends the token as a bearer header only when one is set (#1265)', async () => {
  const pin = { repo: 'sirloinbh/design-system', version: '1.0.0', sha: SHA };
  const seen = [];
  const fetchImpl = async (_url, init) => {
    seen.push(init.headers);
    return { ok: true, status: 200, json: async () => ({ check_runs: [{ name: 'check', conclusion: 'success' }] }) };
  };
  await verifyRelease({ pin, fetchImpl, token: 'secret-token' });
  await verifyRelease({ pin, fetchImpl, token: '' });
  assert.equal(seen[0].authorization, 'Bearer secret-token');
  assert.equal('authorization' in seen[1], false);
});

const fixture = () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'release-check-'));
  const calls = [];
  const clone = (repo, dir) => {
    calls.push(`clone ${repo}`);
    fs.mkdirSync(dir, { recursive: true });
  };
  return { work, calls, clone };
};

test('an app gets this checkout\'s sync files, then installs, checks the format, lints, typechecks and tests', () => {
  const { work, calls, clone } = fixture();
  try {
    const run = (command, args) => {
      calls.push([command, ...args].join(' '));
      return { ok: true, output: '' };
    };
    const result = checkApp({ data, app: 'workout-memo', work, clone, run });
    assert.deepEqual(result, { app: 'workout-memo', ok: true });
    assert.deepEqual(calls, ['clone sirloinbh/workout-memo', 'npm install --ignore-scripts --no-audit --no-fund', 'npm run format:check', 'npm run lint', 'npm run typecheck -w frontend', 'npm run test -w frontend']);
    assert.ok(fs.existsSync(path.join(work, 'workout-memo', '.standards/manifest.json')));
    assert.ok(fs.existsSync(path.join(work, 'workout-memo', 'frontend/src/components/ui/button.tsx')));
    assert.match(summary({ pin: { version: '1.0.0' }, result }), /passed/);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('a broken typecheck stops that app and names the step and the end of the output', () => {
  const { work, clone } = fixture();
  try {
    const output = Array.from({ length: 100 }, (_, i) => `line ${i}`).join('\n');
    const run = (command, args) => (args.includes('typecheck') ? { ok: false, output: `${output}\nerror TS2322: Type 'string' is not assignable` } : { ok: true, output: '' });
    const result = checkApp({ data, app: 'study-log', work, clone, run });
    assert.equal(result.ok, false);
    assert.equal(result.step, 'frontend typecheck');
    assert.match(result.tail, /TS2322/);
    assert.equal(result.tail.split('\n').length, 40);
    const text = summary({ pin: { version: '2.0.0' }, result });
    assert.match(text, /design-system v2\.0\.0 on study-log: failed/);
    assert.match(text, /Failed at \*\*frontend typecheck\*\*/);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  assert.throws(() => checkApp({ data, app: 'nope', work: os.tmpdir(), clone: () => {} }), /unknown app/);
});

test('a failing Prettier or lint check stops that app and names the step (#1220)', () => {
  for (const [script, step] of [['format:check', 'format check'], ['lint', 'lint']]) {
    const { work, clone } = fixture();
    try {
      const calls = [];
      const run = (command, args) => {
        calls.push(args.join(' '));
        return args.includes(script) ? { ok: false, output: `[warn] frontend/src/components/nav-tabs/nav-tabs.tsx` } : { ok: true, output: '' };
      };
      const result = checkApp({ data, app: 'workout-memo', work, clone, run });
      assert.equal(result.ok, false);
      assert.equal(result.step, step);
      assert.match(result.tail, /nav-tabs\.tsx/);
      assert.ok(!calls.some((c) => c.includes('typecheck')), 'later steps do not run');
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  }
});

test('an app that makes knip strict also runs knip last; the others do not (#1233)', () => {
  assert.deepEqual(appSteps({ features: { knipStrict: true } }).map(([step]) => step).at(-1), 'knip');
  assert.ok(!appSteps({ features: { knipStrict: false } }).some(([step]) => step === 'knip'));
  const { work, calls, clone } = fixture();
  try {
    const run = (command, args) => {
      calls.push([command, ...args].join(' '));
      return args.includes('knip') ? { ok: false, output: 'Unused exports (1)\nChartTable  frontend/src/components/chart/chart.tsx' } : { ok: true, output: '' };
    };
    const result = checkApp({ data, app: 'health-log', work, clone, run });
    assert.equal(result.ok, false);
    assert.equal(result.step, 'knip');
    assert.match(result.tail, /ChartTable/);
    assert.equal(calls.at(-1), 'npm run knip');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('knip gets a placeholder test database URL so the app Playwright config loads (#1244)', () => {
  assert.ok(KNIP_ENV.E2E_DATABASE_URL.startsWith('postgres://'));
  const { work, clone } = fixture();
  try {
    const envs = {};
    const run = (command, args, cwd, env) => {
      envs[args.join(' ')] = env;
      return { ok: true, output: '' };
    };
    assert.equal(checkApp({ data, app: 'health-log', work, clone, run }).ok, true);
    assert.deepEqual(envs['run knip'], KNIP_ENV);
    assert.equal(envs['run lint'], undefined, 'other steps keep the plain environment');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('the workflow runs on pin changes, reports every app, and keeps one always-passing gate job', () => {
  const text = fs.readFileSync(path.join(root, '.github/workflows/design-system-release-check.yml'), 'utf8');
  // A path filter would stop the workflow from starting, and a required check would stay "Expected" on every other PR.
  assert.ok(!/^\s+paths:/m.test(text), 'no paths filter');
  assert.match(text, /on:\n\s+pull_request:\n\s+permissions:/);
  assert.match(text, /fail-fast: false/);
  assert.match(text, /design-system-release-check:\n\s+needs: \[detect, app\]\n\s+if: always\(\)/);
  assert.ok(!text.includes('pull-requests: write'), 'the check never writes to the PR');
});

test('a private app is cloned with the App token as an extraheader in the environment, never in the URL or the arguments (#1674)', () => {
  const calls = [];
  const clone = makeClone({ token: 'ghs_secretvalue', spawn: (cmd, args, opts) => (calls.push({ cmd, args, env: opts.env }), { status: 0, stderr: '' }) });
  clone('sirloinbh/job-hunt', '/work/job-hunt');
  const [{ args, env }] = calls;
  assert.deepEqual(args.slice(0, 4), ['clone', '--quiet', '--depth', '1']);
  assert.ok(args.every((a) => !a.includes('ghs_secretvalue')), 'not in the arguments');
  assert.equal(args[4], 'https://github.com/sirloinbh/job-hunt.git');
  assert.equal(env.GIT_CONFIG_COUNT, '1');
  assert.equal(env.GIT_CONFIG_KEY_0, 'http.https://github.com/.extraheader');
  assert.equal(env.GIT_CONFIG_VALUE_0, `AUTHORIZATION: basic ${Buffer.from('x-access-token:ghs_secretvalue').toString('base64')}`);
  assert.equal(env.GIT_TERMINAL_PROMPT, '0');
  assert.equal(cloneEnv('t', {}).GIT_CONFIG_COUNT, '1');
});

test('without a token the clone is anonymous and a failed clone never prints the token (#1674)', () => {
  const calls = [];
  makeClone({ spawn: (cmd, args, opts) => (calls.push(opts.env), { status: 0, stderr: '' }) })('sirloinbh/home', '/work/home');
  assert.equal(calls[0].GIT_CONFIG_COUNT, process.env.GIT_CONFIG_COUNT);
  const basic = Buffer.from('x-access-token:ghs_secretvalue').toString('base64');
  const failing = makeClone({ token: 'ghs_secretvalue', spawn: () => ({ status: 128, stderr: `fatal: bad ghs_secretvalue and ${basic}` }) });
  assert.throws(() => failing('sirloinbh/job-hunt', '/work/x'), (error) => /could not clone sirloinbh\/job-hunt: fatal: bad \*\*\* and \*\*\*/.test(error.message) && !error.message.includes('ghs_secretvalue') && !error.message.includes(basic));
  assert.equal(scrub('nothing here', null), 'nothing here');
});

test('the clone token leaves the environment before the app steps', () => {
  const env = { APP_READ_TOKEN: 'ghs_abc', OTHER: 'kept' };
  assert.equal(takeCloneToken(env), 'ghs_abc');
  assert.deepEqual(env, { OTHER: 'kept' });
  assert.equal(takeCloneToken({ APP_READ_TOKEN: '' }), null);
  assert.equal(takeCloneToken({}), null);
});

test('no job of the release check holds the sync App key, and only the private app gets the read token', () => {
  const text = fs.readFileSync(path.join(root, '.github/workflows/design-system-release-check.yml'), 'utf8');
  assert.ok(!text.includes('SYNC_APP'), 'the App settings are not referenced');
  assert.match(text, /APP_READ_TOKEN: \$\{\{ matrix\.app == 'job-hunt' && secrets\.RELEASE_CHECK_READ_TOKEN \|\| '' \}\}/);
  assert.equal(text.split('secrets.').length - 1, 1, 'one secret, one place');
});

test('no workflow job with the sync App key installs packages or runs app code', () => {
  const dir = path.join(root, '.github/workflows');
  for (const name of fs.readdirSync(dir)) {
    const jobs = fs.readFileSync(path.join(dir, name), 'utf8').split(/^jobs:$/m)[1]?.split(/^ {2}(?=[\w-]+:\s*$)/m) ?? [];
    for (const job of jobs.filter((j) => j.includes('SYNC_APP_PRIVATE_KEY'))) {
      assert.doesNotMatch(job, /\bnpm (ci|install|run|test|exec)\b(?! check)|release-app-check\.mjs --app/, `${name}: ${job.split(':')[0]}`);
    }
  }
});

test('a private app shows pass or fail and the step name, never its output or an error message', () => {
  assert.deepEqual(PRIVATE_APPS, ['job-hunt']);
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/design-system-release-check.yml'), 'utf8');
  for (const app of PRIVATE_APPS) assert.ok(workflow.includes(`matrix.app == '${app}'`), 'the workflow gives the read token to the same apps');
  const fail = (args) => ({ ok: false, output: `HIDDEN-SOURCE ${args.join(' ')}` });
  for (const [options, step] of [
    [{ run: (command, args) => (args.includes('lint') ? fail(args) : { ok: true, output: '' }) }, 'lint'],
    [{ run: () => { throw new Error('HIDDEN-SOURCE'); } }, 'install'],
    [{ clone: () => { throw new Error('HIDDEN-SOURCE'); } }, 'clone'],
  ]) {
    const { work, clone } = fixture();
    try {
      const result = checkApp({ data, app: 'job-hunt', work, clone, ...options });
      assert.deepEqual(result, { app: 'job-hunt', ok: false, step });
      const text = summary({ pin: { version: '1.0.0' }, result });
      assert.ok(!text.includes('HIDDEN'), text);
      assert.match(text, new RegExp(`job-hunt: failed\\n\\nFailed at \\*\\*${step}\\*\\*`));
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  }
});
