import assert from 'node:assert/strict';
import test from 'node:test';
import { mapLimit } from '../lib/github-app.mjs';
import { collectAll, collectKind, OFF, overdueCritical, renderReport, sortAlerts, TokenRejected } from '../lib/security-report.mjs';
import { PRIVATE_REPO, reportRepos, run } from '../security-report.mjs';

const now = new Date('2026-12-15T00:00:00Z');
const dep = (number, severity, created) => ({ number, created_at: created, html_url: `https://x/${number}`, security_advisory: { severity, summary: `dep ${number}` } });

// A fake API: path suffix -> answer (array, null for a 404, or an Error to throw).
const fakeApi = (answers) => async (_method, path) => {
  const key = Object.keys(answers).find((k) => path.includes(k));
  const answer = key ? answers[key] : null;
  if (answer instanceof Error) throw answer;
  return answer;
};

test('collectKind maps severities and tells a switched-off feature from an unreadable one and a rejected token', async () => {
  const spec = { kind: 'dependabot', path: 'dependabot/alerts', severity: (a) => a.security_advisory.severity };
  const ok = await collectKind(fakeApi({ 'dependabot/alerts': [dep(1, 'High', '2026-12-01T00:00:00Z')] }), 'o/a', spec);
  assert.equal(ok[0].severity, 'high');
  const failing = (message) => collectKind(fakeApi({ 'dependabot/alerts': new Error(`GitHub API GET /repos/o/a/x failed: ${message}`) }), 'o/a', spec);
  assert.equal(await collectKind(fakeApi({}), 'o/a', spec), OFF);
  assert.equal(await failing('403 Dependabot alerts are disabled for this repository.'), OFF);
  assert.equal(await failing('403 Code scanning is not enabled for this repository. Please enable code scanning in the repository settings.'), OFF);
  assert.equal(await failing('403 Resource not accessible by personal access token'), null);
  assert.equal(await failing('502 Bad gateway'), null);
  await assert.rejects(failing('401 Bad credentials'), TokenRejected);
});

test('sortAlerts puts severe first and oldest first within a level', () => {
  const a = (severity, createdAt, n) => ({ severity, createdAt, repo: 'o/a', number: n });
  const sorted = sortAlerts([a('low', '2026-01-01', 1), a('critical', '2026-12-01', 2), a('critical', '2026-11-01', 3)]);
  assert.deepEqual(sorted.map((x) => x.number), [3, 2, 1]);
});

test('overdueCritical flags critical alerts older than 7 days only', () => {
  const alerts = [
    { severity: 'critical', createdAt: '2026-12-01T00:00:00Z', repo: 'o/a', number: 1 },
    { severity: 'critical', createdAt: '2026-12-12T00:00:00Z', repo: 'o/a', number: 2 },
    { severity: 'high', createdAt: '2026-01-01T00:00:00Z', repo: 'o/a', number: 3 },
  ];
  assert.deepEqual(overdueCritical(alerts, now).map((a) => a.number), [1]);
});

test('renderReport lists alerts from three repos, "?" for unreadable kinds, "off" for switched-off ones, and secrets as critical', async () => {
  const api = async (_m, path) => {
    const repo = path.split('/')[2] + '/' + path.split('/')[3];
    if (path.includes('/dependabot/')) return [dep(repo.length, 'medium', '2026-12-10T00:00:00Z')];
    if (path.includes('/secret-scanning/')) return repo === 'o/b' ? [{ number: 9, created_at: '2026-11-01T00:00:00Z', html_url: 'https://x/s', secret_type: 'token' }] : [];
    if (repo === 'o/c') return null;
    throw new Error('GitHub API GET x failed: 403 Resource not accessible by personal access token');
  };
  const collected = await collectAll(api, ['o/a', 'o/b', 'o/c'], mapLimit);
  const { markdown, alerts, overdue, unreadable } = renderReport(collected, now);
  assert.equal(alerts.length, 4);
  assert.equal(alerts[0].severity, 'critical');
  assert.deepEqual(overdue.map((a) => a.repo), ['o/b']);
  assert.equal(unreadable.length, 2);
  assert.match(markdown, /\| o\/b \| 1 \| \? \| 1 \|/);
  assert.match(markdown, /\| o\/c \| 1 \| off \| 0 \|/);
  assert.match(markdown, /\*\*Not read in any repo: Code scanning\.\*\*/);
  assert.match(markdown, /more than 7 days:\*\* o\/b#9/);
});

test('reportRepos has the central repo once, plus the targets', () => {
  const repos = reportRepos({ sync: { targets: [{ repo: 'sirloinbh/a' }, { repo: 'sirloinbh/project-standards' }] } });
  assert.deepEqual(repos, ['sirloinbh/project-standards', 'sirloinbh/a']);
});

test('a title with a pipe or a backslash cannot break the table row', () => {
  const alert = { kind: 'dependabot', repo: 'o/a', number: 1, severity: 'high', createdAt: '2026-12-10T00:00:00Z', url: 'https://x/1', title: 'a|b\\c' };
  const { markdown } = renderReport([{ repo: 'o/a', results: { dependabot: [alert], 'code-scanning': [], 'secret-scanning': [] } }], now);
  assert.match(markdown, /a\\\|b\\\\c/);
});

const secretAlerts = async (_m, path) => (path.includes('/secret-scanning/') ? [{ number: 7, created_at: '2026-11-01T00:00:00Z', html_url: 'https://x/hidden-link', secret_type: 'HIDDEN-TITLE' }] : []);

async function runWith({ alertsApi = secretAlerts, existing = [], failing = false } = {}) {
  const lines = [];
  const writes = [];
  const gh = async (method, path, body) => {
    if (failing) throw new Error(`HIDDEN-ERROR ${path}`);
    if (method === 'GET') return existing;
    writes.push({ method, path, body });
    return {};
  };
  const code = await run({ alertsApi, repos: ['o/hidden-repo'], privateClient: async () => gh, print: (l) => lines.push(l), now });
  return { code, output: lines.join('\n'), writes };
}

test('the public output is a neutral line and the list goes to the private repo', async () => {
  const { code, output, writes } = await runWith();
  assert.equal(code, 1);
  assert.equal(output, '::error::security report: fail (see the private report)');
  assert.equal(writes[0].path, `/repos/${PRIVATE_REPO}/issues`);
  assert.match(writes[0].body.body, /o\/hidden-repo \| secret-scanning \| \[#7 HIDDEN-TITLE\]\(https:\/\/x\/hidden-link\)/);
});

test('an existing report issue is updated, with a comment only for overdue alerts', async () => {
  const existing = [{ number: 5, title: 'Daily security report' }];
  const overdue = await runWith({ existing });
  assert.deepEqual(overdue.writes.map((w) => `${w.method} ${w.path.split('/issues/')[1]}`), ['PATCH 5', 'POST 5/comments']);
  const clean = await runWith({ existing, alertsApi: async () => [] });
  assert.equal(clean.code, 0);
  assert.equal(clean.output, 'security report: pass');
  assert.deepEqual(clean.writes.map((w) => w.method), ['PATCH']);
});

test('a failed private write fails the run without printing anything from the report', async () => {
  const { code, output } = await runWith({ failing: true });
  assert.equal(code, 1);
  assert.equal(output, '::error::security report: fail (the private report could not be written)');
});

test('a rejected token fails the run with a message that names the token', async () => {
  const { code, output, writes } = await runWith({ alertsApi: async () => Promise.reject(new Error('GitHub API GET /repos/o/hidden-repo/x failed: 401 Bad credentials')) });
  assert.equal(code, 1);
  assert.equal(output, '::error::security report: fail (GitHub rejected SECURITY_ALERTS_TOKEN: it is expired or wrong)');
  assert.equal(writes.length, 0);
});

test('a kind that no repo can be read for fails the run, and the report does not say "0 open alerts"', async () => {
  const noAccess = async (_m, path) => {
    if (path.includes('/code-scanning/')) throw new Error('GitHub API GET x failed: 403 Resource not accessible by personal access token');
    return [];
  };
  const { code, output, writes } = await runWith({ alertsApi: noAccess });
  assert.equal(code, 1);
  assert.equal(output, '::error::security report: fail (SECURITY_ALERTS_TOKEN reads no repo for: Code scanning)');
  assert.doesNotMatch(writes[0].body.body, /0 open alerts/);
  // A token without access to any repo gets a 404 everywhere.
  const blind = await runWith({ alertsApi: async () => null });
  assert.equal(blind.code, 1);
  assert.doesNotMatch(blind.writes[0].body.body, /0 open alerts/);
  assert.match(blind.output, /reads no repo for: Dependabot, Code scanning, Secret scanning/);
});
