// Daily security report (#1611): the open Dependabot, code scanning and secret scanning alerts of every sync target,
// most severe and oldest first. Pure functions; the CLI is scripts/security-report.mjs.
// A kind the token cannot read (or a repo where the feature is off) is `null` and shows as "?", never as zero.

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'unknown'];
export const OVERDUE_DAYS = 7;
const DAY_MS = 86_400_000;
const PAGE = 100;
const MAX_PAGES = 5;

const KINDS = [
  { kind: 'dependabot', path: 'dependabot/alerts', label: 'Dependabot', severity: (a) => a.security_advisory?.severity ?? a.security_vulnerability?.severity },
  { kind: 'code-scanning', path: 'code-scanning/alerts', label: 'Code scanning', severity: (a) => a.rule?.security_severity_level ?? a.rule?.severity },
  // Secret scanning has no severity: a leaked secret is always treated as critical.
  { kind: 'secret-scanning', path: 'secret-scanning/alerts', label: 'Secret scanning', severity: () => 'critical' },
];

const normalise = (value) => {
  const level = String(value ?? '').toLowerCase();
  if (level === 'error') return 'high';
  if (level === 'warning') return 'medium';
  if (level === 'note') return 'low';
  return SEVERITY_ORDER.includes(level) ? level : 'unknown';
};

/** Open alerts of one kind in one repo: an array of { kind, repo, number, severity, createdAt, url, title }, or null when unreadable. */
export async function collectKind(api, repo, spec) {
  const alerts = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    let batch;
    try {
      batch = await api('GET', `/repos/${repo}/${spec.path}?state=open&per_page=${PAGE}&page=${page}`);
    } catch {
      return null;
    }
    if (!Array.isArray(batch)) return null; // 404 (feature off) or an unreadable answer
    alerts.push(...batch);
    if (batch.length < PAGE) break;
  }
  return alerts.map((a) => ({
    kind: spec.kind,
    repo,
    number: a.number,
    severity: normalise(spec.severity(a)),
    createdAt: a.created_at,
    url: a.html_url,
    title: a.security_advisory?.summary ?? a.rule?.description ?? a.secret_type_display_name ?? a.secret_type ?? '',
  }));
}

/** { repo, results: { dependabot, 'code-scanning', 'secret-scanning' } } for each repo, read with at most `limit` repos in flight. */
export async function collectAll(api, repos, mapLimit) {
  return mapLimit(repos, async (repo) => {
    const results = {};
    for (const spec of KINDS) results[spec.kind] = await collectKind(api, repo, spec);
    return { repo, results };
  });
}

const rank = (alert) => SEVERITY_ORDER.indexOf(alert.severity);

/** Every alert, most severe first, then oldest first. */
export function sortAlerts(alerts) {
  return [...alerts].sort((a, b) => rank(a) - rank(b) || String(a.createdAt).localeCompare(String(b.createdAt)) || a.repo.localeCompare(b.repo));
}

export const ageDays = (alert, now) => Math.floor((now.getTime() - new Date(alert.createdAt).getTime()) / DAY_MS);

/** Critical alerts open for more than OVERDUE_DAYS days. */
export const overdueCritical = (alerts, now) => alerts.filter((a) => a.severity === 'critical' && ageDays(a, now) > OVERDUE_DAYS);

const cell = (value) => String(value ?? '').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

/** The markdown report. `collected` is the output of collectAll. */
export function renderReport(collected, now = new Date()) {
  const alerts = sortAlerts(collected.flatMap((r) => Object.values(r.results).flatMap((v) => v ?? [])));
  const overdue = overdueCritical(alerts, now);
  const unreadable = collected.flatMap((r) => KINDS.filter((k) => r.results[k.kind] === null).map((k) => `${r.repo} (${k.label})`));
  const lines = [`# Security report ${now.toISOString().slice(0, 10)}`, ''];
  const bySeverity = SEVERITY_ORDER.map((s) => `${s}: ${alerts.filter((a) => a.severity === s).length}`).join(', ');
  lines.push(`${alerts.length} open alerts in ${collected.length} repos (${bySeverity}).`, '');
  if (overdue.length) lines.push(`**${overdue.length} critical alert(s) open for more than ${OVERDUE_DAYS} days:** ${overdue.map((a) => `${a.repo}#${a.number}`).join(', ')}`, '');
  lines.push('## Per repo', '', '| Repo | Dependabot | Code scanning | Secret scanning |', '|---|---|---|---|');
  for (const r of collected) {
    const count = (kind) => (r.results[kind] === null ? '?' : String(r.results[kind].length));
    lines.push(`| ${r.repo} | ${count('dependabot')} | ${count('code-scanning')} | ${count('secret-scanning')} |`);
  }
  lines.push('', '## Open alerts, most severe and oldest first', '');
  if (alerts.length === 0) lines.push('None.');
  else {
    lines.push('| Severity | Repo | Kind | Alert | Age (days) |', '|---|---|---|---|---|');
    for (const a of alerts) lines.push(`| ${a.severity} | ${a.repo} | ${a.kind} | [#${a.number} ${cell(a.title)}](${a.url}) | ${ageDays(a, now)} |`);
  }
  if (unreadable.length) lines.push('', '## Not readable', '', `"?" above means the token cannot read these, or the feature is off: ${unreadable.join(', ')}.`);
  return { markdown: `${lines.join('\n')}\n`, alerts, overdue, unreadable };
}

export const REPORT_TITLE = 'Daily security report';
const MAX_BODY = 60_000; // GitHub refuses an issue body over 65536 characters

/**
 * Writes the report into the one open issue titled REPORT_TITLE in `repo`, creating it first if needed. An edit sends no
 * notification, so overdue critical alerts also add a comment.
 */
export async function publishPrivately(gh, repo, { markdown, overdue }) {
  const body = markdown.length > MAX_BODY ? `${markdown.slice(0, MAX_BODY)}\n\n(cut off: the list is too long for one issue)\n` : markdown;
  const open = await gh('GET', `/repos/${repo}/issues?state=open&labels=type%2Fsecurity&per_page=100`);
  if (!Array.isArray(open)) throw new Error('the issues of the private repo cannot be read');
  const found = open.find((i) => i.title === REPORT_TITLE);
  if (!found) {
    await gh('POST', `/repos/${repo}/issues`, { title: REPORT_TITLE, body, labels: ['type/security'] });
    return;
  }
  await gh('PATCH', `/repos/${repo}/issues/${found.number}`, { body });
  if (overdue.length === 0) return;
  const list = overdue.map((a) => `${a.repo}#${a.number}`).join(', ');
  await gh('POST', `/repos/${repo}/issues/${found.number}/comments`, { body: `Critical alerts open for more than ${OVERDUE_DAYS} days: ${list}` });
}
