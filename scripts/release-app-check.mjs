// Checks a design-system release against the apps before the pin moves (#1178, ADR-0031).
// Used by .github/workflows/design-system-release-check.yml on pull requests that change the `design-system` pin in versions.json:
//   node scripts/release-app-check.mjs --pin-changed <base-versions.json> <head-versions.json>   prints true or false
//   node scripts/release-app-check.mjs --matrix                                                  prints the app list as JSON for the job matrix
//   node scripts/release-app-check.mjs --verify-release                                          the pinned commit must have a green design-system `check`
//   node scripts/release-app-check.mjs --app <name> --work <folder>                              clones the app, renders this PR's sync files into it, then
//                                                                                                installs, checks the format, lints, typechecks and tests (and knip where strict)
// A failing app fails the pin PR, not the app sync PRs later. The reason (step and the end of its output) goes to the job summary.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveDesignSystem } from './lib/design-system.mjs';
import { getInstallationToken } from './lib/github-app.mjs';
import { loadAll } from './lib/registry.mjs';
import { MANIFEST_PATH } from './lib/manifest.mjs';
import { planTarget } from './lib/sync-plan.mjs';
import { isUntouched } from './lib/sync-pr.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TAIL_LINES = 40;

/** True when the design-system pin differs between two versions.json texts and the head one names a version. */
export function pinChanged(baseText, headText) {
  const base = JSON.parse(baseText)['design-system'] ?? null;
  const head = JSON.parse(headText)['design-system'] ?? null;
  return Boolean(head?.version) && JSON.stringify(base) !== JSON.stringify(head);
}

/** Apps that receive the shared UI: [{ app, repo }] for every active project with features.ui. */
export function appMatrix(data) {
  return data.projects.projects.filter((p) => p.status === 'active' && p.features?.ui).map((p) => ({ app: p.name, repo: `sirloinbh/${p.repos.umbrella}` }));
}

/** Problems with the pinned release itself: the design-system `check` of the pinned commit must be green (its showcase tests run there, #1186). The token, when set, lifts the anonymous rate limit that failed one run with 403 (#1265). */
export async function verifyRelease({ pin, fetchImpl = fetch, token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN }) {
  if (!pin?.version) return ['the design-system pin has no version'];
  const response = await fetchImpl(`https://api.github.com/repos/${pin.repo}/commits/${pin.sha}/check-runs?per_page=100`, { headers: { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) return [`could not read the checks of ${pin.repo}@${pin.sha.slice(0, 7)}: ${response.status}`];
  const { check_runs: runs } = await response.json();
  const check = runs.find((r) => r.name === 'check');
  if (!check) return [`${pin.repo}@${pin.sha.slice(0, 7)} has no \`check\` run`];
  return check.conclusion === 'success' ? [] : [`the \`check\` of ${pin.repo}@${pin.sha.slice(0, 7)} is ${check.conclusion ?? check.status}`];
}

const STEPS = [
  ['install', ['npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund']]],
  ['format check', ['npm', ['run', 'format:check']]],
  ['lint', ['npm', ['run', 'lint']]],
  ['frontend typecheck', ['npm', ['run', 'typecheck', '-w', 'frontend']]],
  ['frontend tests', ['npm', ['run', 'test', '-w', 'frontend']]],
];
// knip loads the app's Playwright config, which stops without a test database URL; CI sets one, so the check sets a
// placeholder (knip only reads the config and never connects, #1244).
export const KNIP_ENV = { E2E_DATABASE_URL: 'postgres://knip:knip@localhost:5432/knip' };
const KNIP_STEP = ['knip', ['npm', ['run', 'knip']], KNIP_ENV];

/** The steps for one app: knip only where it fails the app's CI (features.knipStrict, #1233). */
export function appSteps(project) {
  return project?.features?.knipStrict ? [...STEPS, KNIP_STEP] : STEPS;
}

function defaultRun(command, args, cwd, env) {
  const out = spawnSync(command, args, { cwd, env: env ? { ...process.env, ...env } : process.env, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 });
  return { ok: out.status === 0, output: `${out.stdout ?? ''}${out.stderr ?? ''}` };
}

/**
 * The environment for one authenticated clone: git reads the token as an HTTP header from GIT_CONFIG_* variables, so it is in
 * neither the URL nor the arguments (no process list, no `.git/config`, no log line shows it). Needs git 2.31 or newer.
 */
export function cloneEnv(token, base = process.env) {
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64');
  return {
    ...base,
    GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${basic}`,
  };
}

/** Removes the token (and its base64 form) from text that may reach a log. */
export function scrub(text, token) {
  if (!token) return text;
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64');
  return text.split(token).join('***').split(basic).join('***');
}

/** A clone function for checkApp. With a token it clones with the header above; without one it clones anonymously. */
export function makeClone({ token = null, spawn = spawnSync } = {}) {
  return (repo, dir) => {
    const out = spawn('git', ['clone', '--quiet', '--depth', '1', `https://github.com/${repo}.git`, dir], { encoding: 'utf8', env: token ? cloneEnv(token) : process.env });
    if (out.status !== 0) throw new Error(`could not clone ${repo}: ${scrub(String(out.stderr ?? '').trim(), token)}`);
  };
}

const defaultClone = makeClone();

/**
 * The installation token for cloning one app repo, from the sync GitHub App (SYNC_APP_ID, SYNC_APP_PRIVATE_KEY), limited to that
 * repository and to `contents: read`. Null when the App settings are missing (local runs) or the App cannot reach the repo: public
 * repos still clone anonymously. The key is removed from the environment afterwards so the app's own install, lint and test
 * steps never inherit it; the token is masked in the Actions log.
 */
export async function cloneToken({ repo, env = process.env, getToken = getInstallationToken, log = console }) {
  const appId = env.SYNC_APP_ID;
  const privateKey = env.SYNC_APP_PRIVATE_KEY;
  delete env.SYNC_APP_PRIVATE_KEY;
  delete env.SYNC_APP_ID;
  if (!appId || !privateKey) return null;
  try {
    const { token } = await getToken({ appId, privateKey, repo, permissions: { contents: 'read' } });
    log.log(`::add-mask::${token}`);
    return token;
  } catch (error) {
    log.warn(`release-app-check: no App token for ${repo} (${error.message}); cloning anonymously`);
    return null;
  }
}

/**
 * Renders this checkout's sync files for one app into a fresh clone and runs the app steps (install, format check, lint, frontend typecheck and tests,
 * and knip where the app makes it strict).
 * Returns { app, ok, step?, tail? }; `step` and `tail` (the end of the output) name why it failed.
 */
export function checkApp({ data, app, work, clone = defaultClone, run = defaultRun, centralSha = '0'.repeat(40) }) {
  const target = data.sync.targets.find((t) => t.project === app);
  if (!target) throw new Error(`unknown app: ${app}`);
  const dir = path.join(work, app);
  clone(target.repo, dir);
  const read = (rel) => (fs.existsSync(path.join(dir, rel)) ? fs.readFileSync(path.join(dir, rel), 'utf8') : null);
  const plan = planTarget({ root, data, target, centralSha, readExisting: read });
  // Like the sync PR: a file that is no longer managed goes, unless the app edited it or keeps it as its own (#1918).
  const previous = JSON.parse(read(MANIFEST_PATH) ?? '{}');
  const kept = new Set([...Object.keys(plan.manifest.files), ...plan.skipped.map((s) => s.path)]);
  for (const [rel, entry] of Object.entries(previous.files ?? {})) {
    if (kept.has(rel) || entry.mode === 'fields') continue;
    const text = read(rel);
    if (text !== null && isUntouched(entry, text)) fs.rmSync(path.join(dir, rel));
  }
  for (const file of plan.files) {
    fs.mkdirSync(path.dirname(path.join(dir, file.path)), { recursive: true });
    fs.writeFileSync(path.join(dir, file.path), file.content);
  }
  const project = data.projects.projects.find((p) => p.name === app);
  for (const [step, [command, args], env] of appSteps(project)) {
    const result = run(command, args, dir, env);
    if (!result.ok) return { app, ok: false, step, tail: result.output.trim().split('\n').slice(-TAIL_LINES).join('\n') };
  }
  return { app, ok: true };
}

/** Markdown for the job summary. */
export function summary({ pin, result }) {
  const head = `### design-system v${pin.version} on ${result.app}: ${result.ok ? 'passed' : 'failed'}`;
  if (result.ok) return `${head}\n\nThe app installs, passes its format check and lint, typechecks, and passes its frontend tests (and knip where strict) with this release.\n`;
  return `${head}\n\nFailed at **${result.step}**. The end of its output:\n\n\`\`\`\n${result.tail}\n\`\`\`\n\nFix the release in design-system (or add the app change a major release needs) before the pin moves.\n`;
}

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const argv = process.argv.slice(2);
  const arg = (name) => argv[argv.indexOf(name) + 1];
  (async () => {
    if (argv[0] === '--pin-changed') {
      console.log(String(pinChanged(fs.readFileSync(argv[1], 'utf8'), fs.readFileSync(argv[2], 'utf8'))));
      return;
    }
    const { data } = loadAll(root);
    if (argv[0] === '--matrix') {
      console.log(JSON.stringify(appMatrix(data)));
    } else if (argv[0] === '--verify-release') {
      const problems = await verifyRelease({ pin: data.versions['design-system'] });
      for (const p of problems) console.error(`release-app-check: ${p}`);
      process.exit(problems.length ? 1 : 0);
    } else if (argv[0] === '--app') {
      // The PR's own release, fetched like the sync does, so the check sees exactly what the apps would get.
      data.designSystemRelease = resolveDesignSystem({ pin: data.versions['design-system'], cacheDir: path.join(root, '.local/design-system') });
      if (!data.designSystemRelease) throw new Error('the design-system pin has no version, so there is no release to check');
      const target = data.sync.targets.find((t) => t.project === arg('--app'));
      const token = target ? await cloneToken({ repo: target.repo }) : null;
      const result = checkApp({ data, app: arg('--app'), work: path.resolve(arg('--work')), clone: makeClone({ token }) });
      const text = summary({ pin: data.versions['design-system'], result });
      if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
      console.log(text);
      process.exit(result.ok ? 0 : 1);
    } else {
      throw new Error('use --pin-changed, --matrix, --verify-release or --app <name> --work <folder>');
    }
  })().catch((error) => {
    console.error(`release-app-check: ${error.message}`);
    process.exit(1);
  });
}
