// Scheduled checks of every public host (#1609): security headers, TLS version, certificate lifetime and cookie flags.
// The host list comes from the registry (proxyApps). `evaluateHost` is pure; `probeHost` does the one HTTPS request.
// A failing check that is listed in scripts/host-check-known.json (with a reason) is a known gap, not a regression:
// the job fails only on a failure that is not listed, and the report says when a listed gap is fixed so the list can shrink.
import https from 'node:https';
import { proxyApps } from './proxy.mjs';

export const MIN_HSTS_SECONDS = 31_536_000;
export const MIN_CERT_DAYS = 14;
export const CHECKS = ['reachable', 'hsts', 'csp', 'nosniff', 'frame', 'tls', 'cert', 'cookies'];
const DAY_MS = 86_400_000;

/** The hosts to check: every active app and shared service. */
export const hostsOf = (data) => proxyApps(data, data.platform.rootDomain).map((a) => a.host);

/** One GET / over HTTPS, redirects not followed. Resolves to { status, headers, setCookies, protocol, validTo } or { error }. */
export function probeHost(host, { timeoutMs = 10_000, request = https.request } = {}) {
  return new Promise((resolve) => {
    const req = request({ host, servername: host, path: '/', method: 'GET', timeout: timeoutMs, headers: { 'User-Agent': 'project-standards-host-check', Accept: 'text/html' }, agent: false }, (res) => {
      const socket = res.socket;
      const cert = socket.getPeerCertificate?.();
      const headers = Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k.toLowerCase(), Array.isArray(v) ? v.join(', ') : String(v)]));
      resolve({ status: res.statusCode, headers, setCookies: [].concat(res.headers['set-cookie'] ?? []), protocol: socket.getProtocol?.() ?? null, validTo: cert?.valid_to ? new Date(cert.valid_to).toISOString() : null });
      res.resume();
      req.destroy();
    });
    req.on('timeout', () => req.destroy(new Error(`no answer within ${Math.round(timeoutMs / 1000)}s`)));
    req.on('error', (e) => resolve({ error: e.code ?? e.message }));
    req.end();
  });
}

const result = (id, ok, detail) => ({ id, ok, detail });

/** The checks for one probe result: [{ id, ok, detail }] in CHECKS order. */
export function evaluateHost(probe, now = new Date()) {
  if (probe.error || !probe.headers) return [result('reachable', false, probe.error ?? 'no answer')];
  const h = probe.headers;
  const out = [result('reachable', true, `HTTP ${probe.status}`)];
  const maxAge = Number(/max-age=(\d+)/i.exec(h['strict-transport-security'] ?? '')?.[1] ?? 0);
  out.push(result('hsts', maxAge >= MIN_HSTS_SECONDS, maxAge ? `max-age=${maxAge}` : 'missing'));
  out.push(result('csp', Boolean(h['content-security-policy']), h['content-security-policy'] ? 'present' : 'missing'));
  out.push(result('nosniff', /nosniff/i.test(h['x-content-type-options'] ?? ''), h['x-content-type-options'] ?? 'missing'));
  const framed = /^(deny|sameorigin)$/i.test((h['x-frame-options'] ?? '').trim()) || /frame-ancestors\s+[^;]+/i.test(h['content-security-policy'] ?? '');
  out.push(result('frame', framed, framed ? 'protected' : 'no X-Frame-Options or frame-ancestors'));
  out.push(result('tls', probe.protocol === 'TLSv1.3' || probe.protocol === 'TLSv1.2', probe.protocol ?? 'unknown'));
  const days = probe.validTo ? Math.floor((new Date(probe.validTo).getTime() - now.getTime()) / DAY_MS) : null;
  out.push(result('cert', days !== null && days >= MIN_CERT_DAYS, days === null ? 'unknown' : `${days} days left`));
  const weak = (probe.setCookies ?? []).flatMap((c) => {
    const name = c.split('=')[0].trim();
    const missing = [/;\s*secure\b/i.test(c) ? null : 'Secure', /;\s*httponly\b/i.test(c) ? null : 'HttpOnly', /;\s*samesite=(lax|strict|none)\b/i.test(c) ? null : 'SameSite'].filter(Boolean);
    return missing.length ? [`${name} lacks ${missing.join(', ')}`] : [];
  });
  out.push(result('cookies', weak.length === 0, weak.length ? weak.join('; ') : `${(probe.setCookies ?? []).length} cookie(s), all flagged`));
  return out;
}

/**
 * Compares the results with the known gaps. `known` is { "<host>": { "<check>": "<reason>" } }.
 * Returns { regressions: [{host, id, detail}], known: [...], fixed: [{host, id, reason}] }; a regression is a failure that is not listed.
 */
export function judge(results, known = {}) {
  const regressions = [];
  const stillKnown = [];
  const fixed = [];
  for (const { host, checks } of results) {
    const listed = known[host] ?? {};
    for (const c of checks) {
      if (!c.ok) (listed[c.id] ? stillKnown : regressions).push({ host, id: c.id, detail: c.detail, reason: listed[c.id] });
    }
    for (const [id, reason] of Object.entries(listed)) {
      const c = checks.find((x) => x.id === id);
      // An unreachable host has only the `reachable` check, so its other listed gaps stay listed.
      if (c?.ok) fixed.push({ host, id, reason });
    }
  }
  return { regressions, known: stillKnown, fixed };
}

/** The markdown section for the daily security report. */
export function renderHostReport(results, verdict, now = new Date()) {
  const lines = [`# Host checks ${now.toISOString().slice(0, 10)}`, ''];
  lines.push(`${results.length} hosts, ${verdict.regressions.length} regression(s), ${verdict.known.length} known gap(s).`, '');
  lines.push(`| Host | ${CHECKS.join(' | ')} |`, `|---|${CHECKS.map(() => '---').join('|')}|`);
  for (const { host, checks } of results) {
    const cell = (id) => {
      const c = checks.find((x) => x.id === id);
      if (!c) return '-';
      if (c.ok) return 'ok';
      return verdict.known.some((k) => k.host === host && k.id === id) ? 'known' : '**FAIL**';
    };
    lines.push(`| ${host} | ${CHECKS.map(cell).join(' | ')} |`);
  }
  if (verdict.regressions.length) lines.push('', '## Regressions', '', ...verdict.regressions.map((r) => `- ${r.host}: ${r.id} (${r.detail})`));
  if (verdict.fixed.length) lines.push('', '## Known gaps that now pass (remove them from scripts/host-check-known.json)', '', ...verdict.fixed.map((f) => `- ${f.host}: ${f.id}`));
  return `${lines.join('\n')}\n`;
}
