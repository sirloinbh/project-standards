// Sync waves (#1055): targets with a lower `wave` are synced first, and the next wave starts only when the CI checks
// of the sync PRs just opened or updated are green. A target with no `wave` belongs to the last wave.

export const DEFAULT_WAIT = {
  timeoutMs: 20 * 60_000, // per wave
  pollMs: 30_000,
  noChecksGraceMs: 3 * 60_000, // a target marked `noCi` is treated as green when its PR shows no check run after this long
};

const GOOD = new Set(['success', 'neutral', 'skipped']);

/** The wave number of a target; `Infinity` when it has none (the last wave). */
export const waveOf = (target) => target.wave ?? Number.POSITIVE_INFINITY;

/** Groups targets by wave, first wave first: [{ wave, label, targets }]. Config order is kept inside a wave. */
export function groupWaves(targets) {
  const byWave = new Map();
  for (const t of targets) {
    const key = waveOf(t);
    if (!byWave.has(key)) byWave.set(key, []);
    byWave.get(key).push(t);
  }
  return [...byWave.keys()]
    .sort((a, b) => a - b)
    .map((wave) => ({ wave, label: Number.isFinite(wave) ? String(wave) : 'last', targets: byWave.get(wave) }));
}

/**
 * The checks that must succeed on a target's sync PR (#1779): its own `requiredChecks`, else its profile's. null for a
 * target marked `noCi`. A target with neither is a configuration error, so a repo is never taken as green by mistake.
 */
export function requiredChecksOf(sync, target) {
  if (target.noCi) return null;
  const required = target.requiredChecks ?? sync.profiles[target.profile]?.requiredChecks;
  if (!required?.length) throw new Error(`sync target ${target.repo}: no requiredChecks in the target or its profile, and no noCi mark`);
  return required;
}

/** A check run is named after its job: `verify`, `ci / verify` in a repo that calls the reusable workflow, or `test (node 24)` in a matrix. */
const jobOf = (name) => name.split(' / ').at(-1).replace(/ \(.*\)$/, '');

/** The required checks that have no run that succeeded, or that have one that did not. A skipped job counts as not succeeded. */
export function missingChecks(runs, required) {
  return (required ?? []).filter((name) => {
    const own = runs.filter((r) => jobOf(r.name) === name);
    // A repo may run the workflow twice for one commit (push and pull request); every one of them must succeed.
    return !own.length || own.some((r) => r.status !== 'completed' || r.conclusion !== 'success');
  });
}

/** Classifies a list of check runs: 'red' (one failed), 'pending' (some not done, or a required one has not succeeded), 'green', or 'none'. */
export function classifyChecks(runs, required = null) {
  if (runs.some((r) => r.status === 'completed' && !GOOD.has(r.conclusion))) return 'red';
  if (missingChecks(runs, required).length || runs.some((r) => r.status !== 'completed')) return 'pending';
  return runs.length ? 'green' : 'none';
}

// A workflow file that cannot be loaded creates no check run, only a workflow run that failed at startup. Reading those
// needs the App's "Actions: Read"; without it this finds nothing and the wait ends in a timeout, which holds the wave too.
async function startupFailure({ api, repo, sha }) {
  try {
    const answer = await api('GET', `/repos/${repo}/actions/runs?head_sha=${sha}&event=pull_request&per_page=100`);
    return (answer?.workflow_runs ?? []).find((r) => r.conclusion === 'startup_failure')?.name ?? null;
  } catch {
    return null;
  }
}

/**
 * Polls the check runs of the commit `sha` in `repo` until they are green or red, or `deadline` passes. The commit and not
 * the branch, because merging the PR deletes the branch (#1860). A PR `number` that is merged meanwhile counts as green: its
 * reviewer took the change. One that is closed without a merge is red. `required` lists the
 * jobs that must succeed (requiredChecksOf); null is a repo without CI, the only case where no check at all is green.
 * Returns { state: 'green' | 'red' | 'timeout', detail }. Needs the App's "Checks: Read" permission.
 */
export async function waitForChecks({ api, repo, sha, number, required, sleep, now = Date.now, deadline, pollMs = DEFAULT_WAIT.pollMs, noChecksGraceMs = DEFAULT_WAIT.noChecksGraceMs, log = () => {} }) {
  if (required === undefined) throw new Error(`${repo}: waitForChecks needs the required checks`);
  if (!sha) throw new Error(`${repo}: waitForChecks needs the commit of the sync PR`);
  const started = now();
  for (;;) {
    // Before the check runs: a merge can cancel runs that were still going, which would read as red.
    const pull = number ? await api('GET', `/repos/${repo}/pulls/${number}`) : null;
    if (pull?.merged) return { state: 'green', detail: 'the PR is already merged' };
    if (pull?.state === 'closed') return { state: 'red', detail: 'the PR was closed without merging' };
    const answer = await api('GET', `/repos/${repo}/commits/${sha}/check-runs?per_page=100`);
    if (!answer) throw new Error(`${repo}: check runs of ${sha} not found`);
    const runs = answer.check_runs ?? [];
    const state = classifyChecks(runs, required);
    const missing = missingChecks(runs, required);
    if (state === 'red') {
      const failed = runs.filter((r) => r.status === 'completed' && !GOOD.has(r.conclusion)).map((r) => r.name);
      return { state: 'red', detail: `failed: ${failed.join(', ')}` };
    }
    if (state === 'green') return { state: 'green', detail: `${runs.length} check(s) passed` };
    if (state === 'none' && now() - started >= noChecksGraceMs) {
      log(`${repo}: no check run appeared within ${Math.round(noChecksGraceMs / 1000)}s; treated as green`);
      return { state: 'green', detail: 'no checks' };
    }
    if (missing.length && runs.every((r) => r.status === 'completed')) {
      const workflow = await startupFailure({ api, repo, sha });
      if (workflow) return { state: 'red', detail: `the workflow ${workflow} failed to start` };
    }
    if (now() + pollMs > deadline) {
      const running = runs.filter((r) => r.status !== 'completed').length;
      return { state: 'timeout', detail: running ? `${running} check(s) still running` : missing.length ? `required check(s) without a success: ${missing.join(', ')}` : 'no check run yet' };
    }
    await sleep(pollMs);
  }
}

/** The one-line explanation of why later waves were held. */
export const describeHold = ({ wave, failures, held }) =>
  `Sync stopped after wave ${wave}: ${failures.map((f) => `${f.target} (${f.reason})`).join('; ')}. Held on their current central commit: ${held.length ? held.join(', ') : 'none'}. Fix the central change, or merge the PR named above; the next push or a manual run of the workflow syncs them. Run it with all_waves for an urgent fix.`;
