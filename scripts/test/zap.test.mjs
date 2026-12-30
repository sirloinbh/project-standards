import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { findingsOf, isAllowed, issueBody, issueTitle, newFindings, repoOfHost, scanHosts } from '../lib/zap.mjs';
import { loadAll } from '../lib/registry.mjs';

const { data } = loadAll(process.cwd());
const report = {
  site: [
    {
      alerts: [
        { pluginid: '10038', name: 'Content Security Policy (CSP) Header Not Set', riskcode: '2', desc: '<p>CSP is <b>missing</b>.</p>', solution: '<p>Set the header.</p>', instances: [{ uri: 'https://a.example/', method: 'GET' }] },
        { pluginid: '10020', name: 'Missing Anti-clickjacking Header', riskcode: '2', instances: [] },
        { pluginid: '90022', name: 'Application Error Disclosure', riskcode: '3', instances: [{ uri: 'https://a.example/x', method: 'POST' }] },
        { pluginid: '10049', name: 'Non-Storable Content', riskcode: '0' },
        { pluginid: '10096', name: 'Timestamp Disclosure', riskcode: '1' },
      ],
    },
  ],
};

test('findingsOf keeps medium and high alerts and strips html', () => {
  const f = findingsOf(report, 'a.example');
  assert.deepEqual(f.map((x) => [x.pluginid, x.risk]), [['10038', 'Medium'], ['10020', 'Medium'], ['90022', 'High']]);
  assert.equal(f[0].desc, 'CSP is missing.');
  assert.deepEqual(f[0].urls, ['GET https://a.example/']);
  assert.deepEqual(findingsOf({}, 'a.example'), []);
  const nested = findingsOf({ site: [{ alerts: [{ pluginid: '1', name: 'x', riskcode: '3', desc: '<scr<script>ipt>alert(1)</scr</script>ipt>' }] }] }, 'a.example');
  assert.doesNotMatch(nested[0].desc, /[<>]/);
});

test('an allowed plugin is dropped, for every host or for the named hosts only', () => {
  const f = findingsOf(report, 'a.example');
  assert.deepEqual(newFindings(f, { 10038: { reason: 'accepted until the CSP lands' } }).map((x) => x.pluginid), ['10020', '90022']);
  assert.equal(isAllowed(f[0], { 10038: { reason: 'only on b.example here', hosts: ['b.example'] } }), false);
  assert.equal(isAllowed(f[0], { 10038: { reason: 'only on a.example here', hosts: ['a.example'] } }), true);
});

test('an allowed entry without a reason is refused', () => {
  const f = findingsOf(report, 'a.example');
  assert.throws(() => newFindings(f, { 10038: {} }), /no reason/);
  assert.throws(() => newFindings(f, { 10038: { reason: 'x' } }), /no reason/);
});

test('the issue names the host, the risk and how to accept it', () => {
  const f = findingsOf(report, 'a.example')[2];
  assert.equal(issueTitle(f), 'ZAP: Application Error Disclosure on a.example');
  const body = issueBody(f, '2026-12-20');
  assert.match(body, /high-risk alert on `a.example`/);
  assert.match(body, /Priority: P2/);
  assert.match(body, /POST https:\/\/a.example\/x/);
  assert.match(body, /scripts\/zap-allowed.json/);
});

test('hosts come from the registry and skip the ones the host check lists as unreachable; each host maps to its repo', () => {
  const known = JSON.parse(fs.readFileSync('scripts/host-check-known.json', 'utf8')).hosts;
  const hosts = scanHosts(data, known);
  const hostSet = new Set(hosts);
  assert.ok(hostSet.has('auth.daysofme.com'));
  assert.ok(!hostSet.has('job-hunt.daysofme.com'), 'not deployed yet');
  assert.ok(hostSet.has('news-digest.daysofme.com'), 'deployed, so it is scanned');
  assert.ok(hostSet.has('home.daysofme.com'), 'deployed, so it is scanned');
  assert.equal(repoOfHost('auth.daysofme.com', data), 'sirloinbh/shared-auth');
  assert.equal(repoOfHost('money-ledger.daysofme.com', data), 'sirloinbh/money-ledger');
  assert.equal(repoOfHost('workout-memo.daysofme.com', data), 'sirloinbh/project-standards', 'off-limits repos get no issue');
  assert.equal(repoOfHost('nobody.daysofme.com', data), null);
});

test('the ZAP image is pinned by digest and the allowed list parses', () => {
  assert.match(data.versions.images.zap, /^ghcr\.io\/zaproxy\/zaproxy:[\w.-]+@sha256:[0-9a-f]{64}$/);
  const allowed = JSON.parse(fs.readFileSync('scripts/zap-allowed.json', 'utf8')).allowed;
  for (const [id, e] of Object.entries(allowed)) assert.ok(/^\d+$/.test(id) && e.reason?.length >= 10, id);
});

test('report opens one issue per new finding in the owning repo, skips duplicates, and names hosts without a report', async () => {
  const { report } = await import('../zap-baseline.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zap-'));
  fs.writeFileSync(path.join(dir, 'auth.daysofme.com.json'), JSON.stringify({ site: [{ alerts: [
    { pluginid: '90022', name: 'Application Error Disclosure', riskcode: '3', instances: [] },
    { pluginid: '10038', name: 'CSP Header Not Set', riskcode: '2', instances: [] },
  ] }] }));
  const posts = [];
  const getClient = async (repo) => async (method, p, body) => {
    if (method === 'GET') return repo === 'sirloinbh/shared-auth' ? [{ title: 'ZAP: CSP Header Not Set on auth.daysofme.com' }] : [];
    posts.push({ repo, p, body });
    return { html_url: 'https://github.com/x/1' };
  };
  const result = await report({ data, getClient, date: '2026-12-20', outDir: dir });
  assert.equal(result.fresh.length, 2);
  assert.deepEqual(posts.map((x) => [x.repo, x.body.title, x.body.labels]), [['sirloinbh/shared-auth', 'ZAP: Application Error Disclosure on auth.daysofme.com', ['type/security', 'priority/P2']]]);
  const missing = new Set(result.missing);
  assert.ok(missing.has('ai.daysofme.com'));
  assert.ok(!missing.has('auth.daysofme.com'));
});

test('an allowed entry with names covers only those alerts of the plugin (#1708)', () => {
  const entry = { 10055: { reason: 'accepted style-src alert', names: ['CSP: style-src unsafe-inline'] } };
  assert.equal(isAllowed({ pluginid: '10055', host: 'a.example', name: 'CSP: style-src unsafe-inline' }, entry), true);
  assert.equal(isAllowed({ pluginid: '10055', host: 'a.example', name: 'CSP: Wildcard Directive' }, entry), false);
});
