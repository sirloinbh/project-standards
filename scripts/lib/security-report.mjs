// Daily security report (#1611): the open Dependabot, code scanning and secret scanning alerts of every sync target,
// most severe and oldest first. Pure functions; the CLI is scripts/security-report.mjs.
// A repo where the feature is off is OFF and shows as "off"; a kind the token cannot read is `null` and shows as "?". Neither is
// ever a zero, and a rejected token stops the run (#1812).

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'unknown'];
export const OVERDUE_DAYS = 7;
/** The feature is not on in this repo, so there is nothing to read. */
export const OFF = 'off';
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

// The 403 answers for a switched-off feature: "Dependabot alerts are disabled for this repository", "Code scanning is not enabled
// for this repository", "Advanced Security must be enabled ...". A missing permission reads "Resource not accessible by ...".
const isOff = (message) => /failed: 403 .*(disabled|not enabled|must be enabled)/is.test(message);

/** GitHub answered 401: the token is wrong or expired, so no repo can be read. */
export class TokenRejected extends Error {}

/** Open alerts of one kind in one repo: an array of { kind, repo, number, severity, createdAt, url, title }, OFF, or null when unreadable. */
export async function collectKind(api, repo, spec) {
  const alerts = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    let batch;
    try {
      batch = await api('GET', `/repos/${repo}/${spec.path}?state=open&per_page=${PAGE}&page=${page}`);
    } catch (error) {
      if (/failed: 401\b/.test(error.message)) throw new TokenRejected('the token was rejected (401)');
      return isOff(error.message) ? OFF : null;
    }
    if (batch === null) return OFF; // the client answers null for a 404
    if (!Array.isArray(batch)) return null;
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

/** The labels of the kinds that no repo gave an answer for. A token without access gets a 404 everywhere, which looks like OFF in a single repo. */
export const unreadKinds = (collected) => KINDS.filter((k) => !collected.some((r) => Array.isArray(r.results[k.kind]))).map((k) => k.label);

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
  const alerts = sortAlerts(collected.flatMap((r) => Object.values(r.results).flatMap((v) => (Array.isArray(v) ? v : []))));
  const overdue = overdueCritical(alerts, now);
  const unreadable = collected.flatMap((r) => KINDS.filter((k) => r.results[k.kind] === null).map((k) => `${r.repo} (${k.label})`));
  const unread = unreadKinds(collected);
  const lines = [`# Security report ${now.toISOString().slice(0, 10)}`, ''];
  const bySeverity = SEVERITY_ORDER.map((s) => `${s}: ${alerts.filter((a) => a.severity === s).length}`).join(', ');
  if (unread.length) lines.push(`**Not read in any repo: ${unread.join(', ')}.** Check the permissions and the expiry date of SECURITY_ALERTS_TOKEN.`, '');
  if (alerts.length || !(unreadable.length || unread.length)) lines.push(`${alerts.length} open alerts in ${collected.length} repos (${bySeverity}).${unreadable.length ? ' Some sources could not be read, see the end.' : ''}`, '');
  else lines.push('No open alerts in the sources that could be read. Some could not be read.', '');
  if (overdue.length) lines.push(`**${overdue.length} critical alert(s) open for more than ${OVERDUE_DAYS} days:** ${overdue.map((a) => `${a.repo}#${a.number}`).join(', ')}`, '');
  lines.push('## Per repo', '', '| Repo | Dependabot | Code scanning | Secret scanning |', '|---|---|---|---|');
  for (const r of collected) {
    const count = (kind) => (r.results[kind] === null ? '?' : r.results[kind] === OFF ? OFF : String(r.results[kind].length));
    lines.push(`| ${r.repo} | ${count('dependabot')} | ${count('code-scanning')} | ${count('secret-scanning')} |`);
  }
  lines.push('', '## Open alerts, most severe and oldest first', '');
  if (alerts.length === 0) lines.push(unreadable.length || unread.length ? 'None in the sources that could be read.' : 'None.');
  else {
    lines.push('| Severity | Repo | Kind | Alert | Age (days) |', '|---|---|---|---|---|');
    for (const a of alerts) lines.push(`| ${a.severity} | ${a.repo} | ${a.kind} | [#${a.number} ${cell(a.title)}](${a.url}) | ${ageDays(a, now)} |`);
  }
  if (unreadable.length) lines.push('', '## Not readable', '', `"?" above means the token cannot read these: ${unreadable.join(', ')}.`);
  return { markdown: `${lines.join('\n')}\n`, alerts, overdue, unreadable, unread };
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
