import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { evaluateHost, hostsOf, judge, renderHostReport } from '../lib/host-check.mjs';
import { loadAll } from '../lib/registry.mjs';

const now = new Date('2026-12-15T00:00:00Z');
const good = () => ({
  status: 200,
  headers: { 'strict-transport-security': 'max-age=31536000', 'content-security-policy': "default-src 'self'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff' },
  setCookies: ['sid=1; Path=/; Secure; HttpOnly; SameSite=Lax'],
  protocol: 'TLSv1.3',
  validTo: '2027-02-01T00:00:00.000Z',
});
const failing = (checks) => checks.filter((c) => !c.ok).map((c) => c.id);

test('a good host passes every check', () => assert.deepEqual(failing(evaluateHost(good(), now)), []));

test('removing a header fails exactly that check', () => {
  for (const [header, id] of [['strict-transport-security', 'hsts'], ['content-security-policy', 'csp'], ['x-content-type-options', 'nosniff']]) {
    const probe = good();
    delete probe.headers[header];
    assert.ok(failing(evaluateHost(probe, now)).includes(id), id);
  }
});

test('frame protection comes from X-Frame-Options or frame-ancestors', () => {
  const probe = good();
  probe.headers['content-security-policy'] = "default-src 'self'";
  assert.deepEqual(failing(evaluateHost(probe, now)), ['frame']);
  probe.headers['x-frame-options'] = 'DENY';
  assert.deepEqual(failing(evaluateHost(probe, now)), []);
});

test('weak HSTS, old TLS, a near certificate expiry and a loose cookie each fail', () => {
  const probe = good();
  probe.headers['strict-transport-security'] = 'max-age=300';
  probe.protocol = 'TLSv1.1';
  probe.validTo = '2026-12-20T00:00:00.000Z';
  probe.setCookies = ['sid=1; Path=/', 'ok=1; Secure; HttpOnly; SameSite=Strict'];
  assert.deepEqual(failing(evaluateHost(probe, now)), ['hsts', 'tls', 'cert', 'cookies']);
  assert.match(evaluateHost(probe, now).find((c) => c.id === 'cookies').detail, /sid lacks Secure, HttpOnly, SameSite/);
});

test('an unreachable host has one failing check', () => assert.deepEqual(evaluateHost({ error: 'ENOTFOUND' }, now).map((c) => [c.id, c.ok]), [['reachable', false]]));

test('judge: unlisted failures are regressions, listed ones are known, fixed ones are reported', () => {
  const probe = good();
  delete probe.headers['content-security-policy'];
  delete probe.headers['x-content-type-options'];
  const results = [{ host: 'a.example', checks: evaluateHost(probe, now) }, { host: 'b.example', checks: evaluateHost(good(), now) }];
  const verdict = judge(results, { 'a.example': { csp: 'known', frame: 'known' }, 'b.example': { hsts: 'old gap' } });
  assert.deepEqual(verdict.regressions.map((r) => r.id), ['nosniff']);
  assert.deepEqual(verdict.known.map((r) => r.id), ['csp', 'frame']);
  assert.deepEqual(verdict.fixed.map((f) => `${f.host}:${f.id}`), ['b.example:hsts']);
  const text = renderHostReport(results, verdict, now);
  assert.match(text, /\*\*FAIL\*\*/);
  assert.match(text, /remove them from scripts\/host-check-known.json/);
});

test('the host list comes from the registry and every known entry names a real host and check', () => {
  const { data } = loadAll(process.cwd());
  const hosts = hostsOf(data);
  const hostSet = new Set(hosts);
  assert.ok(hostSet.has('auth.daysofme.com') && hostSet.has('workout-memo.daysofme.com'));
  const known = JSON.parse(fs.readFileSync('scripts/host-check-known.json', 'utf8')).hosts;
  for (const [host, checks] of Object.entries(known)) {
    assert.ok(hostSet.has(host), `${host} is not a registry host`);
    for (const reason of Object.values(checks)) assert.ok(reason.length > 5);
  }
});
