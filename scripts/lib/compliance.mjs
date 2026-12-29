// Builds the compliance report (docs/compliance.md) and the environment variable matrix
// (docs/env-matrix.md) from what each project repository currently contains.
// Secret values never leave this module: only key names and metadata are rendered.
import { checkManifest, MANIFEST_PATH } from './manifest.mjs';
import { parseEnvExample, ssmProblems } from './env-tags.mjs';
import { BRANCH_PREFIX } from './sync-pr.mjs';
import { opsCells, renderTrend } from './ops.mjs';
import { securityBaseline, securityCells } from './security-baseline.mjs';
import { isStalePending, isStaleSyncPr, STALE_SYNC_DAYS } from './sync-age.mjs';
import { waveOf } from './sync-waves.mjs';
import { APPS_PATH, authAppsProblems } from './auth-apps.mjs';

export { parseEnvExample };

/** Registry cross-check for .env.example values: returns human-readable mismatches. */
export function envMismatches(entries, project) {
  const problems = [];
  const value = (k) => entries.find((e) => e.key === k)?.value;
  if (value('PORT') !== undefined && value('PORT') !== String(project.ports.api)) problems.push(`PORT ${value('PORT')} ≠ registry api ${project.ports.api}`);
  const url = /@localhost:(\d+)\/([a-z0-9_]+)/.exec(value('DATABASE_URL') ?? '');
  if (url && url[1] !== String(project.ports.db)) problems.push(`DATABASE_URL port ${url[1]} ≠ registry db ${project.ports.db}`);
  if (url && url[2] !== project.db.name) problems.push(`DATABASE_URL DB name ${url[2]} ≠ registry ${project.db.name}`);
  if (value('POSTGRES_DB') !== undefined && value('POSTGRES_DB') !== project.db.name) problems.push(`POSTGRES_DB ${value('POSTGRES_DB')} ≠ registry ${project.db.name}`);
  problems.push(...ssmProblems(entries, project.name));
  return problems;
}

/** The tsconfig files of an app repo whose `extends` can name the strictest preset (#1443). */
export const TSCONFIG_PATHS = ['tsconfig.json', 'frontend/tsconfig.json', 'backend/tsconfig.json'];
const STRICTEST = '@sirloinbh/tsconfig/strictest.json';

/** Which of the repo's tsconfig files extend the opt-in strictest preset: { adopted, total }, null when there is no tsconfig. */
export function strictestStatus(read) {
  const texts = TSCONFIG_PATHS.map((p) => read(p)).filter(Boolean);
  if (!texts.length) return null;
  return { adopted: texts.filter((t) => t.includes(STRICTEST)).length, total: texts.length };
}

/**
 * Collects one repository's status. `read(path)` returns text or null; `pulls` are its open PRs.
 * `korean` is the optional result of koreanStats (#493). `paths` is the repo's file list, for the security baseline (#1613).
 * Returns { repo, profile, synced, centralSha, problems, packages, syncPr, env, envProblems, korean }.
 */
export function repoStatus({ target, project, read, pulls = [], now = new Date(), korean = null, paths = null, projects = null }) {
  const manifestText = read(MANIFEST_PATH);
  const manifest = manifestText ? JSON.parse(manifestText) : null;
  const problems = manifest ? checkManifest(manifest, read).map((p) => `${p.path}: ${p.reason}`) : [];
  const packages = [];
  if (manifest) {
    // Sync puts some packages in workspace package.json files (frontend/, backend/), not the root.
    const pkgPaths = ['package.json', ...Object.keys(manifest.files ?? {}).filter((p) => p.endsWith('/package.json'))];
    const pkgs = pkgPaths.map((p) => read(p)).filter(Boolean).map((text) => JSON.parse(text));
    for (const [name, expected] of Object.entries(manifest.packages ?? {})) {
      if (!expected) continue;
      const found = pkgs.map((pkg) => pkg.devDependencies?.[name] ?? pkg.dependencies?.[name]).filter((v) => v !== undefined);
      const actual = found.find((v) => v !== expected) ?? found[0] ?? null;
      packages.push({ name, expected, actual, ok: actual === expected });
    }
  }
  const pr = pulls.find((p) => p.head?.ref?.startsWith(BRANCH_PREFIX));
  const syncPr = pr ? { number: pr.number, url: pr.html_url, sha: pr.head?.sha ?? null, checks: null, ageDays: Math.floor((now - new Date(pr.created_at)) / 86_400_000) } : null;
  const envText = read('.env.example');
  const env = envText ? parseEnvExample(envText) : [];
  return {
    repo: target.repo,
    profile: target.profile,
    synced: Boolean(manifest),
    centralSha: manifest?.centralSha ?? null,
    problems,
    packages,
    syncPr,
    wave: target.wave ?? null,
    env,
    envProblems: project && envText ? envMismatches(env, project) : [],
    korean,
    strictest: strictestStatus(read),
    security: target.profile === 'app' ? securityBaseline({ read, paths, exceptions: project?.rlsExceptions }) : null,
    // shared-auth keeps a copy of the registry's app list (#1651) until it reads the generated file (#1816); null elsewhere.
    authApps: target.repo === 'sirloinbh/shared-auth' && projects ? (authAppsProblems(read(APPS_PATH), projects) ?? ['unknown: apps.ts could not be read']) : null,
  };
}

/**
 * Repos held by a sync wave (#1075, #1055): a repo is held while a repo of an earlier wave has a sync PR with red CI
 * and the repo itself has not reached the current central commit. Returns Map(repo -> the earliest red wave).
 */
export function heldByWave(statuses, centralSha) {
  const red = statuses.filter((s) => !s.unknown && s.syncPr?.checks === 'red');
  const held = new Map();
  for (const s of statuses) {
    if (s.unknown || s.wave === undefined) continue;
    const blockers = red.filter((r) => waveOf({ wave: r.wave ?? undefined }) < waveOf({ wave: s.wave ?? undefined }));
    const current = Boolean(s.centralSha) && Boolean(centralSha) && centralSha !== 'local' && s.centralSha.startsWith(centralSha.slice(0, 7));
    if (blockers.length && !current) held.set(s.repo, Math.min(...blockers.map((r) => waveOf({ wave: r.wave ?? undefined }))));
  }
  return held;
}

/** Wave cell: the target's wave, `held by wave N` when an earlier wave's red sync PR holds it back. */
export function waveCell(s, held) {
  if (s.wave === undefined) return '—';
  const own = s.wave === null ? 'last' : String(s.wave);
  return held.has(s.repo) ? `${own} (held by wave ${held.get(s.repo)})` : own;
}

/** Central commit cell (#1828): the synced commit, with a warning when a central change has waited too long for this repo. */
export function centralCell(s) {
  if (!s.centralSha) return '—';
  const sha = `\`${s.centralSha.slice(0, 7)}\``;
  if (s.pendingError) return `${sha} (waiting changes unknown)`;
  if (!isStalePending(s.pending)) return sha;
  return `${sha} △ ${s.pending.days === null ? 'behind, age unknown' : `${s.pending.days} days behind`}`;
}

/** A Markdown table cell: backslashes first, so a value ending in "\" cannot escape the next "|" (#290). */
export const cell = (s) => String(s).replace(/\\/g, '\\\\').replace(/\|/g, '\\|');

const MARK = { fail: '✗', warn: '△ recommended', plan: '— plan', unknown: '? unknown' };

/** One cell for the repository settings column (#22): failures, recommendations, unknowns. */
function settingsCell(s) {
  if (!s.settings) return s.settingsError ? 'unknown' : '—';
  const count = (status) => s.settings.filter((r) => r.status === status).length;
  const parts = [count('fail') && `✗ ${count('fail')}`, count('warn') && `△ ${count('warn')}`, count('unknown') && `? ${count('unknown')}`].filter(Boolean);
  return parts.length ? parts.join(' ') : '✓';
}

/** One cell for the Korean-text column (#493): a warning (not a failure) while translation is in progress. */
export function koreanCell(k) {
  if (!k) return '—';
  if (!k.markdownFiles && !k.commentLines) return k.partial ? '✓ (partial scan)' : '✓';
  return `△ ${k.markdownFiles} md, ${k.commentLines} comments${k.partial ? ' (partial scan)' : ''}`;
}

/** One cell for the epic structure column (#1065): work issues that have no parent epic. */
export function epicsCell(s) {
  if (!s.epics) return s.epicsError ? 'unknown' : '—';
  return s.epics.orphans.length ? `✗ ${s.epics.orphans.length}` : '✓';
}

/** One cell for the GitHub metadata column (#1307): description, homepage, topics and license against the registry. */
export function metadataCell(s) {
  if (s.metadata === undefined) return s.metadataError ? 'unknown' : '—';
  if (s.metadata === null) return '—';
  return s.metadata.length ? `✗ ${s.metadata.length}` : '✓';
}

/** One cell for the strict tsconfig column (#1443): the preset is opt-in, so no adoption is "—", never a failure. */
export function strictestCell(s) {
  if (!s.strictest || !s.strictest.adopted) return '—';
  return s.strictest.adopted === s.strictest.total ? '✓' : `△ ${s.strictest.adopted}/${s.strictest.total}`;
}

/** Lines for the base image branches whose review date has passed (versions.json imageReview, #1820). */
export function overdueImages(imageReview, today) {
  return Object.entries(imageReview ?? {})
    .filter(([, r]) => r.reviewBy < today)
    .map(([name, r]) => `- ✗ ${name} ${r.branch}: review was due ${r.reviewBy}. ${r.note}.`);
}

export function renderCompliance(statuses, { generatedAt, centralSha, history = null, now = null, imageReview = null }) {
  const lines = [
    '# Compliance status',
    '',
    `<!-- Generated file (scripts/compliance.mjs). Do not edit by hand. Generated: ${generatedAt}, central ${centralSha.slice(0, 7)} -->`,
    '',
    '| Repo | Synced | Central commit synced from | Managed files | Shared packages | Open sync PR | Sync wave | .env.example | Repo settings | GitHub metadata | Korean text | Strict tsconfig | Work issues without epic | CI on main | Alerts (Dependabot / code scanning) | Last deploy | Oldest open PR | Dependabot PRs open over 7 days |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ];
  const held = heldByWave(statuses, centralSha);
  for (const s of statuses) {
    if (s.unknown) {
      lines.push(`| ${s.repo} | unknown (${s.unknown}) | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |`);
      continue;
    }
    const files = !s.synced ? '—' : s.problems.length ? `✗ ${s.problems.length} differ` : '✓ match';
    const pkgs = !s.packages.length ? '—' : s.packages.every((p) => p.ok) ? '✓' : `✗ ${s.packages.filter((p) => !p.ok).map((p) => `${p.name} ${p.actual ?? 'none'}≠${p.expected}`).join(', ')}`;
    const pr = s.syncPr ? `[#${s.syncPr.number}](${s.syncPr.url}) ${isStaleSyncPr(s.syncPr) ? '△ ' : ''}${s.syncPr.ageDays} days old${s.syncPr.checks === 'red' ? ', CI red' : ''}` : 'none';
    const env = s.profile !== 'app' ? '—' : s.envProblems.length ? `✗ ${s.envProblems.length} differ` : '✓';
    const ops = opsCells(s.ops, now ?? new Date());
    lines.push(`| ${s.repo} | ${s.synced ? '✓' : 'not yet'} | ${centralCell(s)} | ${files} | ${pkgs} | ${pr} | ${waveCell(s, held)} | ${env} | ${settingsCell(s)} | ${metadataCell(s)} | ${koreanCell(s.korean)} | ${strictestCell(s)} | ${epicsCell(s)} | ${ops.ci} | ${ops.alerts} | ${ops.merge} | ${ops.pr} | ${ops.deps} |`);
  }
  const apps = statuses.filter((s) => s.profile === 'app');
  if (apps.length) {
    lines.push(
      '',
      '## Security baseline',
      '',
      'What every app must keep before other users sign in (ADR-0033, #1613), read from the repo files: the sign-in guard mounted on `/api` before any route, the managed CSP in `frontend/nginx.conf`, row-level security on every table with a `user_id` except those listed with a reason in `rlsExceptions` of `registry/projects.json` ([user-data.md](user-data.md)), the cross-user data test, and container hardening in `compose.yaml` (no-new-privileges, cap_drop ALL, read-only root filesystem except Postgres; threat H1, [conventions/containers.md](conventions/containers.md); report only for now). `—` means the file is not readable here. A `✗` is a launch blocker: register it as an issue in the app repo.',
      '',
      '| Repo | Sign-in before /api | CSP | Row-level security | Cross-user test | Container hardening |',
      '|---|---|---|---|---|---|',
    );
    for (const s of apps) lines.push(s.unknown ? `| ${s.repo} | unknown | — | — | — | — |` : `| ${s.repo} | ${securityCells(s.security).join(' | ')} |`);
  }
  const withAuthApps = statuses.filter((s) => s.authApps?.length);
  if (withAuthApps.length) {
    lines.push('', '## Shared-auth app list', '', 'shared-auth keeps a hand-made copy of the registry app list in `backend/src/apps.ts` (#1651). An app missing there is treated as open, so a drifting copy can expose an owner-only app. Update the copy in the shared-auth repo.', '');
    for (const s of withAuthApps) for (const p of s.authApps) lines.push(`- ✗ ${s.repo}: ${cell(p)}`);
    lines.push('');
  }
  const waiting = statuses.filter((s) => !s.unknown && (isStalePending(s.pending) || isStaleSyncPr(s.syncPr)));
  if (waiting.length) {
    lines.push('', '## Waiting for a sync', '', `Repos where a central change that applies to them has waited ${STALE_SYNC_DAYS} days or more, or whose sync PR has been open that long (#1828). Merge the open sync PR. When there is none, an earlier wave stopped the sync: fix it, or run the \`sync\` workflow with \`all_waves\`.`, '');
    for (const s of waiting) {
      const files = s.pending ? `${s.pending.count} managed file(s) or value(s) differ from the current standards` : 'no difference from the current standards was found';
      lines.push(`- △ ${s.repo}: ${files}, ${s.syncPr ? `sync PR [#${s.syncPr.number}](${s.syncPr.url}) open for ${s.syncPr.ageDays} days` : 'no open sync PR'}`);
    }
    lines.push('');
  }
  const details = statuses.filter((s) => !s.unknown && (s.problems.length || s.envProblems.length));
  if (details.length) {
    lines.push('', '## Differences', '');
    for (const s of details) {
      lines.push(`### ${s.repo}`, '');
      for (const p of s.problems) lines.push(`- Managed file \`${cell(p)}\``);
      for (const p of s.envProblems) lines.push(`- .env.example: ${cell(p)}`);
      lines.push('');
    }
  }
  const withSettings = statuses.filter((s) => s.settings?.some((r) => r.status !== 'ok'));
  if (withSettings.length) {
    lines.push('', '## Repo settings', '', 'The standards and reasons are in [repo-settings.md](repo-settings.md). Secrets and variables are compared by name only.', '');
    for (const s of withSettings) {
      lines.push(`### ${s.repo}`, '', '| Status | Item | Current | Expected |', '|---|---|---|---|');
      for (const r of s.settings.filter((x) => x.status !== 'ok')) lines.push(`| ${MARK[r.status]} | ${cell(r.label)} | ${cell(r.actual)} | ${cell(r.expected)} |`);
      lines.push('');
    }
  }
  const withMetadata = statuses.filter((s) => s.metadata?.length);
  if (withMetadata.length) {
    lines.push('', '## GitHub metadata', '', 'Each repo shows the description, homepage and topics of `registry/repo-metadata.json` and has a detected license (#1307). `node scripts/repo-metadata.mjs --apply` fixes the first three; the license arrives with the sync PR.', '');
    for (const s of withMetadata) lines.push(`- ${s.repo}: ${s.metadata.map(cell).join(', ')}`);
    lines.push('');
  }
  const withEpics = statuses.filter((s) => s.epics?.orphans.length || s.epics?.closed?.length);
  if (withEpics.length) {
    lines.push('', '## Epic structure', '', 'Every open work issue belongs under an epic, and an epic whose sub-issues are all closed is closed by this run (#1065, std-backlog section 6). Link each issue below as a sub-issue of a fitting epic.', '');
    for (const s of withEpics) {
      lines.push(`### ${s.repo}`, '');
      for (const i of s.epics.orphans) lines.push(`- No epic: [#${i.number}](https://github.com/${s.repo}/issues/${i.number}) ${cell(i.title)}`);
      for (const n of s.epics.closed ?? []) lines.push(`- Closed epic [#${n}](https://github.com/${s.repo}/issues/${n}) (all sub-issues closed)`);
      lines.push('');
    }
  }
  const withKorean = statuses.filter((s) => s.korean?.files.length);
  if (withKorean.length) {
    lines.push('', '## Korean text', '', 'Warning only for now (#493). Markdown files and code-comment lines that still contain Korean; the first 10 files per repo are listed. Literals that must stay Korean are on the allow list in `scripts/lib/korean-text.mjs`.', '');
    for (const s of withKorean) {
      lines.push(`### ${s.repo}`, '', ...s.korean.files.slice(0, 10).map((f) => `- \`${cell(f)}\``));
      if (s.korean.files.length > 10) lines.push(`- and ${s.korean.files.length - 10} more`);
      lines.push('');
    }
  }
  const overdue = overdueImages(imageReview, (now ?? new Date()).toISOString().slice(0, 10));
  if (overdue.length) lines.push('', '## Base images', '', 'Move `images` and `imageReview` in `versions.json` to a supported branch.', '', ...overdue, '');
  lines.push(...renderTrend(history));
  lines.push('', 'To fix, follow "When standards-check fails in a sub-repo" in the [README](../README.md).', '');
  return lines.join('\n');
}

export function renderEnvMatrix(statuses, { generatedAt }) {
  const lines = [
    '# Environment variables at a glance',
    '',
    `<!-- Generated file (scripts/compliance.mjs). The source is each repo's .env.example. Secret values are not shown. Generated: ${generatedAt} -->`,
    '',
    'Rules: [env-conventions.md](env-conventions.md)',
    '',
  ];
  for (const s of statuses.filter((x) => x.profile === 'app')) {
    lines.push(`## ${s.repo}`, '');
    if (s.unknown) {
      lines.push(`Unknown (${s.unknown}).`, '');
      continue;
    }
    if (!s.env.length) {
      lines.push('`.env.example` is missing.', '');
      continue;
    }
    lines.push('| Key | Description | Required | Secret | Default | Used by | SSM parameter | Section |', '|---|---|---|---|---|---|---|---|');
    for (const e of s.env) {
      const shown = e.secret ? '(secret)' : e.value ? `\`${cell(e.value)}\`` : '';
      lines.push(`| \`${e.key}\` | ${cell(e.desc || '(no description)')} | ${e.required ? 'yes' : ''} | ${e.secret ? 'yes' : ''} | ${shown} | ${e.used.join(', ')} | ${e.ssm ? `\`${cell(e.ssm)}\`` : ''} | ${e.section === 'central' ? 'central' : 'project'} |`);
    }
    if (s.envProblems.length) lines.push('', ...s.envProblems.map((p) => `- ✗ ${p}`));
    lines.push('');
  }
  return lines.join('\n');
}
