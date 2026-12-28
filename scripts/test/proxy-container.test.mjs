// The host proxy container starts, passes nginx -t and reloads with the limits its compose file sets (shared-security#32).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { renderProxy } from '../lib/proxy.mjs';
import { loadAll } from '../lib/registry.mjs';
import { root } from './deploy-helpers.mjs';

const files = renderProxy(loadAll(root).data, { domain: 'example.com' });
const content = (name) => files.find((f) => f.path === name).content;
const compose = content('compose.yaml');
const nginx = compose.slice(compose.indexOf('  nginx:'), compose.indexOf('  certbot:'));
const list = (key) => new RegExp(`^    ${key}: \\[(.*)\\]$`, 'm').exec(nginx)[1].split(', ').map((v) => v.replaceAll("'", ''));

test('both proxy containers drop every capability and cannot gain privileges', () => {
  assert.equal(compose.match(/cap_drop: \[ALL\]/g).length, 2);
  assert.equal(compose.match(/no-new-privileges:true/g).length, 2);
  assert.match(nginx, /^    read_only: true$/m);
});

const docker = (...args) => spawnSync('docker', args, { encoding: 'utf8', timeout: 180_000 });
const linux = docker('info', '--format', '{{.OSType}}').stdout?.trim() === 'linux';
const openssl = spawnSync('openssl', ['version']).status === 0;

test('nginx runs with these limits: it starts, passes nginx -t and reloads', { skip: !(linux && openssl) && 'docker or openssl not available' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proxy-container-'));
  let id;
  try {
    // On the server root owns these files; here the container's root has no override, so they are world-readable.
    const live = path.join(dir, 'letsencrypt/live/example.com');
    const allow = path.join(dir, 'allow');
    for (const folder of [live, allow]) fs.mkdirSync(folder, { recursive: true });
    const key = path.join(live, 'privkey.pem');
    const made = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=example.com', '-keyout', key, '-out', path.join(live, 'fullchain.pem')], { encoding: 'utf8' });
    assert.equal(made.status, 0, made.stderr);
    fs.writeFileSync(path.join(allow, 'admin-allowed.conf'), '192.0.2.1 1;\n');
    const conf = path.join(dir, 'apps.conf');
    fs.writeFileSync(conf, content('nginx/apps.conf'));
    for (const entry of ['.', 'letsencrypt', 'letsencrypt/live', 'letsencrypt/live/example.com', 'allow']) fs.chmodSync(path.join(dir, entry), 0o755);
    for (const file of [key, path.join(live, 'fullchain.pem'), path.join(allow, 'admin-allowed.conf'), conf]) fs.chmodSync(file, 0o644);

    const run = docker(
      'run', '--detach', '--read-only',
      ...list('tmpfs').flatMap((v) => ['--tmpfs', v]),
      ...list('cap_drop').flatMap((v) => ['--cap-drop', v]),
      ...list('cap_add').flatMap((v) => ['--cap-add', v]),
      ...list('security_opt').flatMap((v) => ['--security-opt', v]),
      '--volume', `${conf}:/etc/nginx/conf.d/default.conf:ro`,
      '--volume', `${allow}:/etc/nginx/allow:ro`,
      '--volume', `${path.join(dir, 'letsencrypt')}:/etc/letsencrypt:ro`,
      /^    image: (.+)$/m.exec(nginx)[1],
    );
    assert.equal(run.status, 0, run.stderr);
    id = run.stdout.trim();
    await sleep(3000);
    const logs = () => docker('logs', id).stderr;
    assert.equal(docker('inspect', '--format', '{{.State.Running}}', id).stdout.trim(), 'true', logs());
    for (const args of [['nginx', '-t'], ['nginx', '-s', 'reload']]) {
      const done = docker('exec', id, ...args);
      assert.equal(done.status, 0, done.stderr);
    }
    await sleep(1000);
    assert.doesNotMatch(logs(), /\[(emerg|alert)\]/);
  } finally {
    if (id) docker('rm', '--force', id);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
