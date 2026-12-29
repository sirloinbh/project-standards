// How long a repo has waited for a central change (#1828): the report compares the repo's manifest with what a sync would
// write now, so central commits that do not change the repo never count.
import { execFileSync } from 'node:child_process';

/** A repo waiting this many days, or a sync PR open this long, is shown as a warning. */
export const STALE_SYNC_DAYS = 3;
const DAY_MS = 86_400_000;

// What a sync renders from; used when the changed files' own templates did not change (a version, a registry value, the CI pin).
const SYNC_INPUTS = ['templates', 'versions.json', 'registry', 'sync.config.json', 'scripts', 'security', '.github/workflows'];

/** Paths (files, or `packages`/`registry`/`service` values) a sync would change, and the central sources they come from. */
export function pendingChanges(manifest, planned) {
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const names = [...new Set([...Object.keys(manifest.files ?? {}), ...Object.keys(planned.files ?? {})])];
  const changed = names.filter((p) => !same(manifest.files?.[p], planned.files?.[p]));
  const values = ['packages', 'registry', 'service'].filter((key) => !same(manifest[key], planned[key]));
  const sources = [...new Set(changed.flatMap((p) => [manifest.files?.[p]?.source, planned.files?.[p]?.source]).filter(Boolean))];
  return { paths: [...changed, ...values], sources };
}

/** Commit time (ISO) of the oldest central commit after `fromSha` that changed one of `paths`; null when none did. */
function oldestCommit(root, fromSha, toSha, paths) {
  if (!paths.length) return null;
  const out = execFileSync('git', ['log', '--first-parent', '-m', '--reverse', '--format=%cI', `${fromSha}..${toSha}`, '--', ...paths], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return out.split('\n').find(Boolean) ?? null;
}

/**
 * { count, days } for a repo a sync would change: how many files and values wait, and for how many days the oldest one has.
 * `days` is null when git cannot tell (a shallow checkout, an unknown commit). Returns null when nothing waits.
 */
export function syncPending({ root, manifest, planned, centralSha, now = new Date() }) {
  const { paths, sources } = pendingChanges(manifest, planned);
  if (!paths.length) return null;
  let since = null;
  try {
    since = oldestCommit(root, manifest.centralSha, centralSha, sources) ?? oldestCommit(root, manifest.centralSha, centralSha, SYNC_INPUTS);
  } catch {
    // The age stays unknown; the number of waiting files is still reported.
  }
  return { count: paths.length, days: since ? Math.max(0, Math.floor((now - new Date(since)) / DAY_MS)) : null };
}

/** True when the repo has waited too long, or nobody can tell for how long. */
export const isStalePending = (pending) => Boolean(pending) && (pending.days === null || pending.days >= STALE_SYNC_DAYS);
export const isStaleSyncPr = (syncPr) => (syncPr?.ageDays ?? 0) >= STALE_SYNC_DAYS;
