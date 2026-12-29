import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { proxyApps, renderProxy } from '../lib/proxy.mjs';
import { loadAll } from '../lib/registry.mjs';

const root = path.join(import.meta.dirname, '..', '..');
const { data } = loadAll(root);
const domain = 'example.com';
const files = new Map(renderProxy(data, { domain }).map((f) => [f.path, f.content]));
const conf = files.get('nginx/apps.conf');
const active = data.projects.projects.filter((p) => p.status === 'active');

test('every active app gets a server block for its subdomain and registry web port', () => {
  assert.equal(active.length, 12);
  for (const p of active) {
    const block = conf.split(/\n\n(?=# )/).find((b) => b.includes(`server_name ${p.name}.${domain};`));
    assert.ok(block, p.name);
    assert.match(block, new RegExp(`proxy_pass http://127\\.0\\.0\\.1:${p.ports.web};`), p.name);
    assert.match(block, /listen 443 ssl;/);
    assert.match(block, /Strict-Transport-Security/);
  }
  assert.equal(proxyApps(data, domain).length, 17);
});

test('study-log waits 300 s for /api/ on the shared proxy and no other app or path changes (#1114)', () => {
  const block = (host) => conf.split(/\n\n(?=# )/).find((b) => b.includes(`server_name ${host};`));
  const study = block(`study-log.${domain}`);
  const api = study.match(/location \/api\/ \{([\s\S]*?)\n {2}\}/)[1];
  assert.match(api, /proxy_pass http:\/\/127\.0\.0\.1:8102;/);
  assert.match(api, /proxy_set_header Host \$host;/);
  assert.match(api, /proxy_set_header X-Forwarded-Proto https;/);
  assert.match(api, /proxy_read_timeout 300s;/);
  assert.match(api, /proxy_send_timeout 300s;/);
  assert.match(api, /client_max_body_size 21m;/, 'the body limit matches the app (#1117)');
  assert.doesNotMatch(study.replace(api, ''), /proxy_(read|send)_timeout/, 'the main location keeps the default');
  for (const p of active.filter((a) => a.service.apiTimeoutSec === undefined && a.service.apiBodyMb === undefined && a.service.largeBodies === undefined))
    assert.doesNotMatch(block(`${p.name}.${domain}`), /proxy_(read|send)_timeout|client_max_body_size|location \/api\//, p.name);
});

test('the shared sign-in gets auth.<domain> on its registry web port (ADR-0015)', () => {
  const block = conf.split(/\n\n(?=# )/).find((b) => b.includes(`server_name auth.${domain};`));
  assert.ok(block, 'auth block');
  assert.match(block, /proxy_pass http:\/\/127\.0\.0\.1:8110;/);
  const redirect = conf.split('\n\n').find((b) => b.includes('return 301'));
  assert.ok(redirect.includes(`auth.${domain}`), 'HTTP redirects auth too');
});

test('the AI service gets ai.<domain> on its registry web port (ADR-0017)', () => {
  const block = conf.split(/\n\n(?=# )/).find((b) => b.includes(`server_name ai.${domain};`));
  assert.ok(block, 'ai block');
  assert.match(block, /proxy_pass http:\/\/127\.0\.0\.1:8111;/);
  const redirect = conf.split('\n\n').find((b) => b.includes('return 301'));
  assert.ok(redirect.includes(`ai.${domain}`), 'HTTP redirects ai too');
});

test('the wiki site gets wiki.<domain> on its registry web port (develop-skill#103)', () => {
  const block = conf.split(/\n\n(?=# )/).find((b) => b.includes(`server_name wiki.${domain};`));
  assert.ok(block, 'wiki block');
  assert.match(block, /proxy_pass http:\/\/127\.0\.0\.1:8119;/);
  assert.ok(conf.split('\n\n').find((b) => b.includes('return 301')).includes(`wiki.${domain}`), 'HTTP redirects wiki too');
});

test('HTTP redirects only app names, and unknown names get nothing', () => {
  const redirect = conf.split('\n\n').find((b) => b.includes('return 301'));
  for (const p of active) assert.ok(redirect.includes(`${p.name}.${domain}`), p.name);
  assert.match(conf, /listen 80 default_server;\n  return 444;/);
  assert.match(conf, /listen 443 ssl default_server;\n  ssl_reject_handshake on;/);
  assert.match(conf, new RegExp(`/etc/letsencrypt/live/${domain}/fullchain\\.pem`));
});

test('the wildcard certificate is issued with DNS validation and renewal pings healthchecks.io', () => {
  const cert = files.get('cert.sh');
  assert.match(cert, /--dns-route53/);
  assert.match(cert, new RegExp(`--cert-name ${domain} -d ${domain} -d '\\*\\.${domain}'`));
  assert.match(cert, /CERTBOT_AWS_ACCESS_KEY_ID/);
  assert.match(cert, /HEALTHCHECK_URL_CERT/);
  assert.match(cert, /renew --dry-run/);
  assert.match(files.get('cert-renew.service'), /ExecStart=\/bin\/bash \/opt\/project-standards\/proxy\/cert\.sh renew/);
  assert.match(files.get('cert-renew.timer'), /OnCalendar=/);
});

test('compose pins the images from versions.json and keeps certbot out of `up`', () => {
  const compose = files.get('compose.yaml');
  assert.ok(compose.includes(`image: ${data.versions.images.nginx}`));
  assert.ok(compose.includes(`image: ${data.versions.images.certbot}`));
  assert.match(data.versions.images.certbot, /^certbot\/dns-route53:v[\d.]+@sha256:[0-9a-f]{64}$/);
  assert.match(compose, /network_mode: host/);
  assert.match(compose, /profiles: \[certbot\]/);
});

test('no file has leftover placeholders', () => {
  for (const [file, content] of files) assert.doesNotMatch(content, /undefined|\{\{/, file);
});

test('refuses to render without a root domain or for an app outside it', () => {
  const unset = structuredClone(data);
  unset.platform.rootDomain = null;
  assert.throws(() => renderProxy(unset), /rootDomain is not set yet \(#539\)/);
  const copy = structuredClone(data);
  copy.projects.projects[0].service.domain = 'other.net';
  assert.throws(() => renderProxy(copy, { domain }), /workout-memo: service\.domain "other\.net" is not covered/);
});

test('the command writes the files with Linux line endings', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'proxy-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/proxy-config.mjs'), '--out', out, '--domain', domain]);
    const written = fs.readFileSync(path.join(out, 'nginx/apps.conf'), 'utf8');
    assert.equal(written, conf.replace(/\r\n/g, '\n'));
    assert.doesNotMatch(fs.readFileSync(path.join(out, 'cert.sh'), 'utf8'), /\r/);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('without --domain the command uses the registry root domain', () => {
  assert.equal(data.platform.rootDomain, 'daysofme.com');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'proxy-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts/proxy-config.mjs'), '--out', out]);
    const written = fs.readFileSync(path.join(out, 'nginx/apps.conf'), 'utf8');
    assert.match(written, /server_name workout-memo\.daysofme\.com;/);
    assert.match(written, /\/etc\/letsencrypt\/live\/daysofme\.com\/fullchain\.pem/);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('cert.sh is valid bash', { skip: spawnSync('bash', ['--version']).status !== 0 && 'bash not found' }, () => {
  const result = spawnSync('bash', ['-n'], { input: files.get('cert.sh'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

test('only money-ledger gets a public origin: its own port, one exact path and method, straight to the API port', () => {
  const ml = data.projects.projects.find((p) => p.name === 'money-ledger');
  assert.deepEqual(ml.service.publicOrigin, { port: 8443, path: '/kakao/skill', method: 'POST' });
  assert.deepEqual(active.filter((p) => p.service.publicOrigin).map((p) => p.name), ['money-ledger']);
  const blocks = conf.split(/\n\n(?=# |server \{)/);
  const block = blocks.find((b) => b.includes('listen 8443 ssl;'));
  assert.ok(block);
  assert.ok(block.includes(`server_name money-ledger.${domain};`));
  assert.match(block, /location = \/kakao\/skill \{\n {4}limit_except POST \{ deny all; \}\n {4}client_max_body_size 16k;/);
  assert.ok(block.includes(`proxy_pass http://127.0.0.1:${ml.ports.api};`), 'goes to the API port, not the web port');
  assert.ok(!block.includes(`127.0.0.1:${ml.ports.web};`));
  assert.match(block, /proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;/);
  assert.match(block, /location \/ \{\n {4}return 404;/);
  assert.match(block, /Strict-Transport-Security/);
  assert.match(conf, /listen 8443 ssl default_server;\n {2}ssl_reject_handshake on;/);
  assert.equal(conf.split('listen 8443').length - 1, 2, 'one reject server and one app server');
  assert.equal(conf.split(/listen (?!80|443)\d+ /).length, 3, 'no other extra port');
});

test('without a publicOrigin the config has no extra port and is the same as before', () => {
  const plain = structuredClone(data);
  for (const p of plain.projects.projects) delete p.service.publicOrigin;
  const out = renderProxy(plain, { domain }).find((f) => f.path === 'nginx/apps.conf').content;
  assert.doesNotMatch(out, /listen (?!80|443)\d+/);
  assert.doesNotMatch(out, /Extra public ports/);
  assert.ok(out.endsWith('}\n'));
});

test('a public origin port that is a registry port or used twice is refused', () => {
  const clash = structuredClone(data);
  clash.projects.projects.find((p) => p.name === 'money-ledger').service.publicOrigin.port = 8101;
  assert.throws(() => renderProxy(clash, { domain }), /already a registry port/);
  const twice = structuredClone(data);
  twice.projects.projects.find((p) => p.name === 'study-log').service.publicOrigin = { port: 8443, path: '/x', method: 'GET' };
  assert.throws(() => renderProxy(twice, { domain }), /used by two apps/);
});

test('every server has per-address connection and request limits and shorter client timeouts, lower for the sign-in', () => {
  const head = conf.slice(0, conf.indexOf('server {'));
  for (const line of [
    'limit_conn_zone $binary_remote_addr zone=perip_conn:10m;',
    'limit_req_zone $binary_remote_addr zone=perip_req:10m rate=50r/s;',
    'limit_conn perip_conn 100;',
    'limit_req zone=perip_req burst=200 nodelay;',
    'limit_conn_status 429;',
    'limit_req_status 429;',
    'client_header_timeout 15s;',
    'client_body_timeout 30s;',
  ])
    assert.ok(head.includes(line), line);
  assert.match(head, /zone=perip_auth:10m rate=10r\/s;/);
  const blocks = conf.split(/\n\n(?=# )/);
  const auth = blocks.find((b) => b.includes(`server_name auth.${domain};`));
  assert.match(auth, /limit_req zone=perip_auth burst=60 nodelay;/);
  // Only the sign-in overrides the request limit; no server drops the connection limit or the timeouts.
  assert.equal(conf.split('limit_req zone=').length - 1, 2);
  assert.equal(conf.split('limit_conn perip_conn').length - 1, 1);
});

test('the proxy image can read the wildcard include of the admin allow list inside geo (#1820)', () => {
  const [, major, minor] = /^nginx:(\d+)\.(\d+)/.exec(data.versions.images.nginx).map(Number);
  assert.ok(major > 1 || minor >= 30, 'nginx before 1.30 reads `include admin-*.conf` in a geo block as one file name and refuses the config');
});
