// Engineering numbers per repo for docs/metrics.md (#1306): merged PRs, CI duration on main, and the response times a load run recorded.
// Collected by the daily compliance run through the GitHub API; every value is read separately, and one the token cannot read is null and shows as "-".
// Test counts and Lighthouse scores are not read from the API (they live in CI logs and artifacts); the report says so instead of guessing.

const DAY_MS = 86_400_000;
export const LATENCY_PATH = 'docs/metrics-latency.json';
export const CI_RUNS = 20;

const safe = async (fn) => {
  try {
    return await fn();
  } catch {
    return null;
  }
};

/** Median of numbers, or null for none. */
export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Minutes a run took, from its start to its last update, or null when a time is missing. */
export function runMinutes(run) {
  const start = Date.parse(run.run_started_at ?? run.created_at ?? '');
  const end = Date.parse(run.updated_at ?? '');
  return Number.isFinite(start) && Number.isFinite(end) && end >= start ? (end - start) / 60_000 : null;
}

/** { total, last30d } merged PR counts from the search API, or null. */
export async function mergedPrCounts(api, repo, now = new Date()) {
  const since = new Date(now - 30 * DAY_MS).toISOString().slice(0, 10);
  const q = (extra) => `/search/issues?q=${encodeURIComponent(`repo:${repo} is:pr is:merged${extra}`)}&per_page=1`;
  const all = await api('GET', q(''));
  const recent = await api('GET', q(` merged:>=${since}`));
  return all && recent ? { total: all.total_count, last30d: recent.total_count } : null;
}

/** Median minutes of the newest successful runs of the ci workflow on main: { minutes, runs }, or null. */
export async function ciDuration(api, repo, branch = 'main') {
  const result = await api('GET', `/repos/${repo}/actions/workflows/ci.yml/runs?branch=${encodeURIComponent(branch)}&status=success&per_page=${CI_RUNS}`);
  if (!result) return null;
  const minutes = (result.workflow_runs ?? []).map(runMinutes).filter((m) => m !== null);
  return { minutes: median(minutes), runs: minutes.length };
}

/** { backend: { lines, branches, functions }, frontend: {...} } from the messages of the coverage step's notices ("backend: lines 96.72%, branches ..."). */
export function parseCoverageNotices(messages) {
  const found = {};
  for (const message of messages) {
    const m = /^(\w+): lines ([\d.]+)%, branches ([\d.]+)%, functions ([\d.]+)%/.exec(message ?? '');
    if (m) found[m[1]] = { lines: Number(m[2]), branches: Number(m[3]), functions: Number(m[4]) };
  }
  return found;
}

/** Coverage of the newest successful ci run on main, read from the notice annotations of its verify job: an object, or null when nothing can be read. */
export async function coverageNumbers(api, repo, branch = 'main') {
  const runs = await api('GET', `/repos/${repo}/actions/workflows/ci.yml/runs?branch=${encodeURIComponent(branch)}&status=success&per_page=1`);
  const run = runs?.workflow_runs?.[0];
  if (!run) return null;
  const jobs = await api('GET', `/repos/${repo}/actions/runs/${run.id}/jobs?per_page=30`);
  const verify = (jobs?.jobs ?? []).find((job) => /verify$/.test(job.name));
  if (!verify) return null;
  const annotations = await api('GET', `/repos/${repo}/check-runs/${verify.id}/annotations?per_page=50`);
  const found = parseCoverageNotices((annotations ?? []).filter((a) => a.title === 'Test coverage').map((a) => a.message));
  return Object.keys(found).length ? found : null;
}

/** Collects the numbers of one repo. */
export async function collectMetrics(api, repo, { now = new Date(), branch = 'main' } = {}) {
  return {
    prs: await safe(() => mergedPrCounts(api, repo, now)),
    ci: await safe(() => ciDuration(api, repo, branch)),
    coverage: await safe(() => coverageNumbers(api, repo, branch)),
  };
}

const cell = (v) => (v === null || v === undefined ? '-' : String(v).replace(/\\/g, '\\\\').replace(/\|/g, '\\|'));
const round1 = (n) => Math.round(n * 10) / 10;

/**
 * docs/metrics.md. `statuses` are the compliance statuses (each may carry `metrics`); `latency` is the parsed docs/metrics-latency.json
 * ({ measuredAt, target, requests, concurrency, endpoints: [{ path, p50, p95, errors }] }) or null.
 */
export function renderMetrics(statuses, { generatedAt, latency = null }) {
  const rows = statuses.filter((s) => s.metrics).map((s) => {
    const m = s.metrics;
    const ci = m.ci && m.ci.minutes !== null ? `${round1(m.ci.minutes)} min (median of ${m.ci.runs})` : null;
    const pct = (n) => (n === undefined || n === null ? null : `${n}%`);
    return `| ${cell(s.repo)} | ${cell(m.prs?.total)} | ${cell(m.prs?.last30d)} | ${cell(ci)} | ${cell(pct(m.coverage?.backend?.lines))} | ${cell(pct(m.coverage?.frontend?.lines))} |`;
  });
  const lines = [
    `<!-- Generated file. Do not edit it by hand. Made by scripts/compliance.mjs from the GitHub API, ${generatedAt} -->`,
    '# Engineering numbers',
    '',
    'Made by the daily compliance run (#1306). A `-` means the value could not be read.',
    '',
    '## Repositories',
    '',
    '| Repo | Merged PRs | Merged in 30 days | CI on main (successful ci runs) | Backend line coverage | Frontend line coverage |',
    '|---|---|---|---|---|---|',
    ...rows,
    '',
    'Line coverage comes from the notice the coverage step (#1338) puts on the verify job of the newest successful ci run on main; a repo without that step or without a frontend measurement shows `-`. Test counts and Lighthouse scores are not collected here: they live in CI logs and artifacts, and the Lighthouse step of the reusable CI prints its scores in each run summary.',
    '',
    '## Response times',
    '',
  ];
  if (latency?.endpoints?.length) {
    lines.push(
      `Measured ${cell(latency.measuredAt)} against ${cell(latency.target)}, ${cell(latency.requests)} requests per endpoint, ${cell(latency.concurrency)} at a time (\`node scripts/load-probe.mjs\`, committed by hand in \`${LATENCY_PATH}\`).`,
      '',
      '| Endpoint | p50 (ms) | p95 (ms) | Errors |',
      '|---|---|---|---|',
      ...latency.endpoints.map((e) => `| ${cell(e.path)} | ${cell(e.p50)} | ${cell(e.p95)} | ${cell(e.errors)} |`),
    );
  } else {
    lines.push(`No load run is recorded yet. Run \`node scripts/load-probe.mjs <base-url> <path>...\` against a local or staging stack (never production data changes: it only sends GET requests) and save its JSON as \`${LATENCY_PATH}\`.`);
  }
  return `${lines.join('\n')}\n`;
}
