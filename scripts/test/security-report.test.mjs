import assert from 'node:assert/strict';
import test from 'node:test';
import { mapLimit } from '../lib/github-app.mjs';
import { collectAll, collectKind, overdueCritical, renderReport, sortAlerts } from '../lib/security-report.mjs';
import { reportRepos } from '../security-report.mjs';

const now = new Date('2026-12-15T00:00:00Z');
const dep = (number, severity, created) => ({ number, created_at: created, html_url: `https://x/${number}`, security_advisory: { severity, summary: `dep ${number}` } });

// A fake API: path suffix -> answer (array, null for a 404, or an Error to throw).
const fakeApi = (answers) => async (_method, path) => {
  const key = Object.keys(answers).find((k) => path.includes(k));
  const answer = key ? answers[key] : null;
  if (answer instanceof Error) throw answer;
  return answer;
};

test('collectKind maps severities and returns null when unreadable', async () => {
  const spec = { kind: 'dependabot', path: 'dependabot/alerts', severity: (a) => a.security_advisory.severity };
  const ok = await collectKind(fakeApi({ 'dependabot/alerts': [dep(1, 'High', '2026-12-01T00:00:00Z')] }), 'o/a', spec);
  assert.equal(ok[0].severity, 'high');
  assert.equal(await collectKind(fakeApi({}), 'o/a', spec), null);
  assert.equal(await collectKind(fakeApi({ 'dependabot/alerts': new Error('403') }), 'o/a', spec), null);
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

test('renderReport lists alerts from three repos, "?" for unreadable kinds, and secrets as critical', async () => {
  const api = async (_m, path) => {
    const repo = path.split('/')[2] + '/' + path.split('/')[3];
    if (path.includes('/dependabot/')) return [dep(repo.length, 'medium', '2026-12-10T00:00:00Z')];
    if (path.includes('/secret-scanning/')) return repo === 'o/b' ? [{ number: 9, created_at: '2026-11-01T00:00:00Z', html_url: 'https://x/s', secret_type: 'token' }] : [];
    return null;
  };
  const collected = await collectAll(api, ['o/a', 'o/b', 'o/c'], mapLimit);
  const { markdown, alerts, overdue, unreadable } = renderReport(collected, now);
  assert.equal(alerts.length, 4);
  assert.equal(alerts[0].severity, 'critical');
  assert.deepEqual(overdue.map((a) => a.repo), ['o/b']);
  assert.equal(unreadable.length, 3);
  assert.match(markdown, /\| o\/b \| 1 \| \? \| 1 \|/);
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
