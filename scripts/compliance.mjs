// Writes docs/compliance.md and docs/env-matrix.md.
// Usage:
//   node scripts/compliance.mjs --local <repo-name>=<checkout> ...   preview from local clones
//   node scripts/compliance.mjs --apply                              compliance workflow (GitHub App)
// --apply reads every sync target through the API and, if the reports changed, opens or updates
// the PR "chore/compliance-report" in the central repository.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authListed } from './lib/auth-apps.mjs';
import { renderCompliance, renderEnvMatrix, repoStatus } from './lib/compliance.mjs';
import { closeFinishedEpics, collectEpicState } from './lib/epics.mjs';
import { syncPending } from './lib/sync-age.mjs';
import { planTarget } from './lib/sync-plan.mjs';
import { classifyChecks } from './lib/sync-waves.mjs';
import { collectMetrics, LATENCY_PATH, renderMetrics } from './lib/metrics.mjs';
import { collectOps, countItems, HISTORY_PATH, updateHistory } from './lib/ops.mjs';
import { createClient, getInstallationToken, mapLimit } from './lib/github-app.mjs';
import { koreanStats, scannable } from './lib/korean-text.mjs';
import { APPS_PATH } from './lib/auth-apps.mjs';
import { securityFiles } from './lib/security-baseline.mjs';
import { MANIFEST_PATH } from './lib/manifest.mjs';
import { loadAll } from './lib/registry.mjs';
import { openRemote } from './lib/remote-repo.mjs';
import { collectSettings, evaluateSettings } from './lib/repo-settings.mjs';
import { lastWorkflowCommit, withDesignSystem } from './sync.mjs';
import { desiredMetadata, liveMetadata, metadataProblems } from './lib/repo-metadata.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CENTRAL = 'sirloinbh/project-standards';
const REPORT_BRANCH = 'chore/compliance-report';

// The generated-at comment changes every run; compare reports without it.
export const withoutStamp = (text) => text.replace(/<!-- Generated file[^>]*-->/g, '');

// With `meta.previousHistory` (the text of docs/compliance-history.csv, '' when absent) the reports also carry today's line
// of the history and the trend table (#1057); local previews leave it out.
export function renderReports(statuses, meta) {
  const reports = {};
  let history = null;
  if (meta.previousHistory !== undefined) {
    history = updateHistory(meta.previousHistory, (meta.now ?? new Date()).toISOString().slice(0, 10), countItems(statuses));
    reports[HISTORY_PATH] = history;
  }
  return { 'docs/compliance.md': renderCompliance(statuses, { ...meta, history }), 'docs/env-matrix.md': renderEnvMatrix(statuses, meta), 'docs/metrics.md': renderMetrics(statuses, { generatedAt: meta.generatedAt, latency: meta.latency ?? null }), ...reports };
}

// A status lost to a GitHub rate limit even after retries says nothing about the repo, so the report is not
// published over the previous one (#464). The next scheduled run tries again.
const RATE_LIMITED = /\b(403|429)\b.*rate limit/i;

/** Repositories whose status was lost to a rate limit; the report is not published while any remain. */
export const rateLimitedRepos = (statuses) => statuses.filter((s) => s.rateLimited).map((s) => s.repo);

/** Every file path under dir, skipping directories the Korean-text check never reads. */
function walk(dir, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const next = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (!['node_modules', '.git', 'dist', 'build', 'coverage'].includes(e.name)) out.push(...walk(dir, next));
    } else out.push(next);
  }
  return out;
}

const projectOf = (data, target) => data.projects.projects.find((p) => p.name === target.project);

function localStatuses(data, local, now) {
  return data.sync.targets.map((target) => {
    const dir = local[target.repo.split('/')[1]];
    if (!dir) return { repo: target.repo, profile: target.profile, unknown: 'no local clone' };
    const read = (rel) => (fs.existsSync(path.join(dir, rel)) ? fs.readFileSync(path.join(dir, rel), 'utf8') : null);
    const korean = koreanStats(scannable(walk(dir)).map((p) => ({ path: p, text: read(p) ?? '' })));
    return repoStatus({ target, project: projectOf(data, target), read, now, korean, paths: walk(dir), projects: authListed(data) });
  });
}

/** Returns the function that tells what a sync to `centralSha` would still change in a repo (#1828). */
function pendingReader({ data, centralSha, now }) {
  let workflowSha = null;
  return (target, manifest, read) => {
    // Prepared on first use, so a failed design-system fetch blanks this value instead of ending the run.
    if (!workflowSha) {
      withDesignSystem(data);
      workflowSha = lastWorkflowCommit(centralSha);
    }
    const planned = planTarget({ root, data, target, centralSha, workflowSha, readExisting: read }).manifest;
    return syncPending({ root, manifest, planned, centralSha, now });
  };
}

export async function remoteStatuses({ data, getClient, now = new Date(), pendingOf = null }) {
  const statuses = [];
  const metadata = desiredMetadata(root, data);
  for (const target of data.sync.targets) {
    try {
      const api = await getClient(target.repo);
      const repo = await openRemote(api, target.repo);
      // One archive instead of one request per file: 8,000 files a run are above the App's hourly limit (#1799).
      await repo.fetchArchive();
      await repo.fetchText(MANIFEST_PATH);
      const manifest = repo.read(MANIFEST_PATH) ? JSON.parse(repo.read(MANIFEST_PATH)) : { files: {} };
      await mapLimit([...Object.keys(manifest.files ?? {}), '.env.example', 'package.json'], repo.fetchText);
      const pulls = await api('GET', `/repos/${target.repo}/pulls?state=open&per_page=100`);
      const picked = scannable(repo.paths());
      await mapLimit(picked, repo.fetchText);
      const korean = koreanStats(picked.map((p) => ({ path: p, text: repo.read(p) ?? '' })));
      // The security baseline (#1613) reads the app file, the nginx file, the migrations and the cross-user test files.
      await mapLimit(securityFiles(repo.paths()), repo.fetchText);
      if (target.repo === 'sirloinbh/shared-auth') await repo.fetchText(APPS_PATH);
      const status = repoStatus({ target, project: projectOf(data, target), read: repo.read, pulls, now, korean, paths: repo.paths(), projects: authListed(data) });
      // What a sync would still change is judged separately, so a failed plan only blanks this value (#1828).
      if (pendingOf && status.synced) {
        try {
          status.pending = pendingOf(target, manifest, repo.read);
        } catch (error) {
          status.pendingError = error.message;
          console.warn(`compliance: could not plan the sync of ${target.repo}: ${error.message}`);
        }
      }
      // Settings are judged separately so a missing permission only blanks this column (#22).
      try {
        status.settings = evaluateSettings(await collectSettings(api, target.repo), target);
      } catch (error) {
        status.settingsError = error.message;
        status.rateLimited = RATE_LIMITED.test(error.message);
      }
      // The GitHub description, homepage, topics and license are compared with registry/repo-metadata.json (#1307); a repo without an entry shows "—".
      try {
        const want = metadata[target.repo.split('/')[1]];
        status.metadata = want ? metadataProblems(want, liveMetadata(await api('GET', `/repos/${target.repo}`))) : null;
      } catch (error) {
        status.metadataError = error.message;
        status.rateLimited ||= RATE_LIMITED.test(error.message);
      }
      // The backlog structure is judged separately too, so a missing Issues permission only blanks this column (#1065).
      try {
        status.epics = await collectEpicState(api, target.repo);
      } catch (error) {
        status.epicsError = error.message;
        status.rateLimited ||= RATE_LIMITED.test(error.message);
      }
      // The CI state of the sync PR decides whether a later wave is held (#1075); it needs Checks: Read, else it stays unknown.
      if (status.syncPr?.sha) {
        try {
          const checks = await api('GET', `/repos/${target.repo}/commits/${status.syncPr.sha}/check-runs?per_page=100`);
          status.syncPr.checks = checks ? classifyChecks(checks.check_runs ?? []) : null;
        } catch {
          status.syncPr.checks = null;
        }
      }
      // Operations values are read one by one inside collectOps, so a missing permission blanks only that value (#1057).
      status.ops = await collectOps(api, target.repo, { pulls, now });
      // Engineering numbers for docs/metrics.md (#1306); each value is read separately and a missing permission blanks only that value.
      status.metrics = await collectMetrics(api, target.repo, { now });
      statuses.push(status);
    } catch (error) {
      statuses.push({ repo: target.repo, profile: target.profile, unknown: error.message, rateLimited: RATE_LIMITED.test(error.message) });
    }
  }
  return statuses;
}

/** Closes the epics whose sub-issues are all closed and records them on the status; a failure only blanks that repo's column (#1065). */
export async function closeFinished({ statuses, getClient }) {
  for (const s of statuses) {
    if (!s.epics?.finished.length) continue;
    try {
      s.epics.closed = await closeFinishedEpics(await getClient(s.repo), s.repo, s.epics.finished);
    } catch (error) {
      console.warn(`compliance: could not close finished epics of ${s.repo}: ${error.message}`);
    }
  }
}

/** Opens or updates the report PR in the central repository when the reports changed. */
export async function publishReports({ api, reports, centralSha }) {
  const repo = await openRemote(api, CENTRAL);
  const outputs = Object.keys(reports);
  await mapLimit(outputs, repo.fetchText);
  const changed = outputs.filter((p) => withoutStamp(repo.read(p) ?? '') !== withoutStamp(reports[p]));
  if (!changed.length) return { status: 'unchanged' };
  const tree = await api('POST', `/repos/${CENTRAL}/git/trees`, { base_tree: repo.treeSha, tree: changed.map((p) => ({ path: p, mode: '100644', type: 'blob', content: reports[p] })) });
  const commit = await api('POST', `/repos/${CENTRAL}/git/commits`, {
    message: `docs: update compliance report (project-standards@${centralSha.slice(0, 7)})\n\n- Why: the state of the sub-repos changed\n- Changes: ${changed.join(', ')}`,
    tree: tree.sha,
    parents: [repo.baseSha],
  });
  const exists = await api('GET', `/repos/${CENTRAL}/git/ref/heads/${REPORT_BRANCH}`);
  if (exists) await api('PATCH', `/repos/${CENTRAL}/git/refs/heads/${REPORT_BRANCH}`, { sha: commit.sha, force: true });
  else await api('POST', `/repos/${CENTRAL}/git/refs`, { ref: `refs/heads/${REPORT_BRANCH}`, sha: commit.sha });
  const pulls = await api('GET', `/repos/${CENTRAL}/pulls?state=open&per_page=100`);
  const open = pulls.find((p) => p.head.ref === REPORT_BRANCH);
  const title = 'docs: update compliance report';
  const body = [
    '## What changed',
    `Regenerated ${changed.map((p) => `\`${p}\``).join(', ')} from the current state of the sub-repos.`,
    '',
    '## Why',
    '- The scheduled run (compliance.yml) produced content that differs from the previous report.',
    '',
    '## Main changes',
    '| File | Change |',
    '|---|---|',
    ...changed.map((p) => `| \`${p}\` | generated |`),
    '',
    '## Verification',
    '- The reports contain no secret values (key names and descriptions only).',
    '',
    '## Check before merging',
    '- None',
    '',
    '## Impact',
    '- None. Only docs change.',
    '',
  ].join('\n');
  const pr = open
    ? await api('PATCH', `/repos/${CENTRAL}/pulls/${open.number}`, { title, body })
    : await api('POST', `/repos/${CENTRAL}/pulls`, { title, head: REPORT_BRANCH, base: repo.defaultBranch, body });
  return { status: open ? 'updated' : 'opened', pr: pr.html_url, changed };
}

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  const { data } = loadAll(root);
  const now = new Date();
  const centralSha = process.env.GITHUB_SHA ?? 'local';
  const latencyFile = path.join(root, LATENCY_PATH);
  const latency = fs.existsSync(latencyFile) ? JSON.parse(fs.readFileSync(latencyFile, 'utf8')) : null;
  const meta = { generatedAt: now.toISOString().slice(0, 16).replace('T', ' ') + ' UTC', centralSha, now, latency, imageReview: data.versions.imageReview };
  const write = (reports) => {
    for (const [rel, text] of Object.entries(reports)) fs.writeFileSync(path.join(root, rel), text);
    console.log(`wrote ${Object.keys(reports).join(', ')}`);
  };
  if (args.includes('--apply')) {
    const credentials = { appId: process.env.SYNC_APP_ID, privateKey: process.env.SYNC_APP_PRIVATE_KEY };
    let requests = 0;
    process.on('exit', () => console.log(`compliance: ${requests} API requests sent with the App's installation tokens`)); // the limit is about 5,000 an hour
    const getClient = async (repo) => createClient({ token: (await getInstallationToken({ ...credentials, repo })).token, onRequest: () => requests++ });
    remoteStatuses({ data, getClient, now, pendingOf: pendingReader({ data, centralSha, now }) })
      .then(async (statuses) => {
        await closeFinished({ statuses, getClient });
        const central = await openRemote(await getClient(CENTRAL), CENTRAL);
        const previousHistory = (await central.fetchText(HISTORY_PATH)) ?? '';
        const reports = renderReports(statuses, { ...meta, previousHistory });
        write(reports);
        const limited = rateLimitedRepos(statuses);
        if (limited.length) {
          console.error(`compliance: not published, GitHub rate limit after retries for ${limited.join(', ')}`);
          process.exit(1);
        }
        const result = await publishReports({ api: await getClient(CENTRAL), reports, centralSha });
        console.log(`compliance: ${result.status}${result.pr ? ` ${result.pr}` : ''}`);
      })
      .catch((error) => {
        console.error(`compliance: ${error.message}`);
        process.exit(1);
      });
  } else {
    const local = {};
    for (let i = 0; i < args.length; i++) {
      if (args[i] !== '--local') continue;
      const [name, dir] = args[++i].split('=');
      local[name] = path.resolve(dir);
    }
    write(renderReports(localStatuses(data, local, now), meta));
  }
}
