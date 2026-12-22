// Weekly OWASP ZAP baseline scan (#1610). The scan itself is `zap-baseline.py` in the pinned image (passive only: it
// spiders for a minute and reads responses, it never attacks). This module turns the JSON reports into findings, drops the
// ones the allowed list explains, and renders one issue per new finding in the repo that owns the host.
import { hostsOf } from './host-check.mjs';

export const RISK_NAMES = { 3: 'High', 2: 'Medium', 1: 'Low', 0: 'Informational' };
const MIN_RISKCODE = 2; // medium and high only
const MAX_URLS = 5;

/** The hosts to scan: every registry host except those the host check lists as not reachable yet. */
export function scanHosts(data, knownGaps = {}) {
  return hostsOf(data).filter((h) => !knownGaps[h]?.reachable);
}

const CENTRAL = 'sirloinbh/project-standards';
// workout-memo and health-log take no issues from this project until their maintainer allows it (user decision 2026-12-06), so their findings are filed here.
const CENTRAL_ONLY = new Set(['sirloinbh/workout-memo', 'sirloinbh/health-log']);

/** The repo that gets the issue for a host: the app repo or shared service repo, or the central repo for the repos above. Null for an unknown host. */
export function repoOfHost(host, data) {
  const name = host.split('.')[0];
  const app = data.projects.projects.find((p) => p.service?.subdomain === name);
  const service = (data.projects.sharedServices ?? []).find((p) => p.subdomain === name);
  const repo = app ? data.sync.targets.find((t) => t.project === app.name)?.repo : service ? `sirloinbh/${service.repo}` : null;
  if (!repo) return null;
  return CENTRAL_ONLY.has(repo) ? CENTRAL : repo;
}

/** Medium and high alerts of one ZAP JSON report: [{ host, pluginid, name, risk, riskcode, desc, solution, urls[] }]. */
export function findingsOf(report, host) {
  const sites = Array.isArray(report?.site) ? report.site : [];
  return sites.flatMap((site) =>
    (site.alerts ?? [])
      .filter((a) => Number(a.riskcode) >= MIN_RISKCODE)
      .map((a) => ({
        host,
        pluginid: String(a.pluginid),
        name: String(a.name ?? a.alert ?? a.pluginid),
        riskcode: Number(a.riskcode),
        risk: RISK_NAMES[Number(a.riskcode)] ?? String(a.riskcode),
        desc: stripHtml(a.desc),
        solution: stripHtml(a.solution),
        urls: (a.instances ?? []).map((i) => `${i.method ?? 'GET'} ${i.uri}`).slice(0, MAX_URLS),
      })),
  );
}

/** Plain text of a ZAP html fragment. Tags are removed until none is left, then any stray angle bracket goes too, so the text never carries markup into an issue. */
function stripHtml(text = '') {
  let out = String(text);
  for (let previous = ''; previous !== out; ) {
    previous = out;
    out = out.replace(/<[^<>]*>/g, '');
  }
  return out.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * `allowed` is { "<pluginid>": { reason, hosts?: ["<host>"], names?: ["<alert name>"] } }. A finding is allowed when its plugin is listed and
 * the entry has no `hosts` or names this host, and has no `names` or names this alert (one plugin can raise several alerts). An entry without a reason is refused (throws), so every exception is explained.
 */
export function isAllowed(finding, allowed = {}) {
  const entry = allowed[finding.pluginid];
  if (!entry) return false;
  if (!entry.reason || String(entry.reason).length < 10) throw new Error(`zap-allowed.json: plugin ${finding.pluginid} has no reason`);
  return (!entry.hosts || entry.hosts.includes(finding.host)) && (!entry.names || entry.names.includes(finding.name));
}

export const issueTitle = (f) => `ZAP: ${f.name} on ${f.host}`;

export function issueBody(f, date) {
  return [
    '## Summary',
    `The weekly OWASP ZAP baseline scan found a ${f.risk.toLowerCase()}-risk alert on \`${f.host}\`: **${f.name}** (plugin ${f.pluginid}).`,
    '',
    '## Why',
    f.desc || 'See the ZAP alert reference for the plugin id.',
    '',
    '## Tasks',
    `- [ ] ${f.solution || 'Fix it, or explain in scripts/zap-allowed.json (project-standards) why it is accepted'}`,
    '',
    '## Done when',
    '- [ ] The next weekly scan does not report this alert for this host',
    '',
    '## Blocked by',
    '- None',
    '',
    '## Notes',
    `- Priority: ${f.riskcode >= 3 ? 'P2 — high-risk web finding' : 'P3 — medium-risk web finding'}`,
    '- Parent issue: sirloinbh/project-standards#1610 (weekly ZAP baseline scan)',
    `- Found on ${date} at: ${f.urls.length ? f.urls.map((u) => `\`${u}\``).join(', ') : 'the site root'}`,
    '- Source: scripts/zap-baseline.mjs (workflow zap-baseline). The scan is passive; to accept this alert add its plugin id with a reason to scripts/zap-allowed.json in project-standards.',
  ].join('\n');
}

/** Findings that are not allowed. */
export const newFindings = (findings, allowed) => findings.filter((f) => !isAllowed(f, allowed));
