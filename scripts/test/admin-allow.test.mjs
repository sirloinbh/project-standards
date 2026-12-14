import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { renderProxy } from '../lib/proxy.mjs';
import { loadAll } from '../lib/registry.mjs';

const root = path.join(import.meta.dirname, '..', '..');
const { data } = loadAll(root);
const files = new Map(renderProxy(data, { domain: 'example.com' }).map((f) => [f.path, f.content]));
const conf = files.get('nginx/apps.conf');
const adminBlock = conf.split(/\n\n(?=# )/).find((b) => b.includes('server_name admin.example.com;'));
const hasBash = spawnSync('bash', ['--version']).status === 0;

test('the admin host passes only /admin and the local health probe, and 404s everything else (#1614)', () => {
  assert.ok(adminBlock, 'the shared-security host has a block');
  assert.match(adminBlock, /location ~ \^\/admin\(\?:\/\|\$\) \{\n\s+if \(\$admin_allowed = 0\) \{ return 404; \}/);
  assert.match(adminBlock, /location = \/api\/health \{\n\s+if \(\$remote_addr != 127\.0\.0\.1\) \{ return 404; \}/);
  assert.match(adminBlock, /location \/ \{\n\s+return 404;/);
  assert.match(adminBlock, /proxy_pass http:\/\/127\.0\.0\.1:8117;/);
  // Only two locations pass anything on; the catch-all does not.
  assert.equal(adminBlock.match(/proxy_pass/g).length, 2);
});

test('the admin host replaces X-Forwarded-For, so a client cannot forge its address', () => {
  assert.match(adminBlock, /proxy_set_header X-Forwarded-For \$remote_addr;/);
  assert.doesNotMatch(adminBlock, /proxy_add_x_forwarded_for/);
});

test('the allow list is a geo map that is closed by default and read from the mounted directory', () => {
  assert.match(conf, /geo \$admin_allowed \{\n\s+default 0;\n\s+include \/etc\/nginx\/allow\/admin-\*\.conf;\n\}/);
  assert.match(files.get('compose.yaml'), /\.\/nginx\/allow:\/etc\/nginx\/allow:ro/);
  // Regenerating the proxy files must never overwrite the live list.
  assert.ok(![...files.keys()].some((k) => k.startsWith('nginx/allow')));
});

test('no other host uses the allow list', () => {
  const others = conf.split(/\n\n(?=# )/).filter((b) => b.includes('listen 443 ssl;') && !/server_name admin\.example\.com;/.test(b));
  assert.ok(others.length > 10);
  for (const b of others) assert.doesNotMatch(b, /admin_allowed/);
});

test('admin-allow.sh is valid bash and never prints the key pair', { skip: !hasBash && 'bash not found' }, () => {
  const script = files.get('admin-allow.sh');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'admin-allow-')), 'admin-allow.sh');
  fs.writeFileSync(file, script.replace(/\r\n/g, '\n'));
  assert.equal(spawnSync('bash', ['-n', file]).status, 0);
  assert.match(script, /printf 'user = "%s:%s"/, 'the key pair goes to curl on standard input');
  assert.doesNotMatch(script, /--user|-u "/);
});

// Runs parse_list from the generated script in bash.
function parse(value) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'admin-allow-'));
  const file = path.join(dir, 'admin-allow.sh');
  fs.writeFileSync(file, files.get('admin-allow.sh'));
  const r = spawnSync('bash', ['-c', `source "$1"; parse_list "$2"`, 'bash', file.replace(/\\/g, '/'), value], { encoding: 'utf8' });
  return { status: r.status, out: r.stdout, err: r.stderr };
}

test('parse_list turns addresses and ranges into geo lines', { skip: !hasBash && 'bash not found' }, () => {
  const ok = parse('203.0.113.4, 198.51.100.0/24\n2001:db8::1 2001:db8::/32;10.0.0.1');
  assert.equal(ok.status, 0, ok.err);
  assert.equal(ok.out, '203.0.113.4 1;\n198.51.100.0/24 1;\n2001:db8::1 1;\n2001:db8::/32 1;\n10.0.0.1 1;\n');
  assert.equal(parse('').out, '', 'an empty list gives no lines, so nobody is allowed');
});

test('parse_list refuses anything that is not an address, so nginx never reads it as config', { skip: !hasBash && 'bash not found' }, () => {
  for (const bad of ['999.1.1.1', '1.2.3', '1.2.3.4/33', '1.2.3.4 1; allow all', 'all', '*', '1.2.3.4/x', '$host', '1.2.3.4;deny', '::::']) {
    const r = parse(bad);
    assert.notEqual(r.status, 0, bad);
    assert.match(r.err, /not an address/, bad);
  }
});
