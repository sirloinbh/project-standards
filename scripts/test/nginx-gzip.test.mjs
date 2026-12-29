// The app nginx compresses text answers (#1801), checked in the real image where Docker runs (CI).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { loadAll } from '../lib/registry.mjs';
import { renderProfile } from '../lib/templates.mjs';
import { buildVars } from '../lib/vars.mjs';
import { root } from './deploy-helpers.mjs';

const { data } = loadAll(root);
const target = data.sync.targets.find((t) => t.project === 'study-log');
const conf = renderProfile({ root, profile: 'app', folders: ['common', 'deploy', 'app'], vars: buildVars(data, target, { centralSha: 'abcdef1234567' }) }).find((f) => f.path === 'frontend/nginx.conf').content;
const apiPort = data.projects.projects.find((p) => p.name === 'study-log').ports.api;

test('text types are compressed for the HTTP/1.0 host proxy too, and event streams are not', () => {
  for (const line of ['gzip on;', 'gzip_vary on;', 'gzip_proxied any;', 'gzip_http_version 1.0;', 'gzip_min_length 1024;']) assert.ok(conf.includes(`\n  ${line}\n`), line);
  const types = /^ {2}gzip_types (.+);$/m.exec(conf)[1].split(' ');
  for (const type of ['text/css', 'application/javascript', 'text/javascript', 'application/json', 'image/svg+xml', 'application/manifest+json']) assert.ok(types.includes(type), type);
  assert.ok(!types.includes('text/event-stream') && !types.includes('*'));
});

const docker = (...args) => spawnSync('docker', args, { encoding: 'utf8', timeout: 180_000 });
const linux = docker('info', '--format', '{{.OSType}}').stdout?.trim() === 'linux';

test('the nginx image serves scripts, styles and API JSON compressed', { skip: !linux && 'docker not available' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nginx-gzip-'));
  let id;
  try {
    const long = 'const value = 1; '.repeat(200);
    fs.mkdirSync(path.join(dir, 'html/assets'), { recursive: true });
    const write = (name, text) => fs.writeFileSync(path.join(dir, name), text, { mode: 0o644 });
    write('html/index.html', '<!doctype html>');
    write('html/assets/a.js', long);
    write('html/assets/a.css', 'a { color: red }\n'.repeat(200));
    write('html/assets/small.js', 'x');
    write('app.conf', conf);
    // Stands in for the API behind /api/.
    write('api.conf', `server {\n  listen ${apiPort};\n  location /api/data { default_type application/json; return 200 '${JSON.stringify({ long })}'; }\n  location /api/stream { default_type text/event-stream; return 200 '${long}'; }\n}\n`);
    for (const entry of ['.', 'html', 'html/assets']) fs.chmodSync(path.join(dir, entry), 0o755);
    const run = docker(
      'run', '--detach', '--publish', '127.0.0.1::80', '--add-host', 'api:127.0.0.1',
      '--volume', `${dir}/app.conf:/etc/nginx/conf.d/default.conf:ro`, '--volume', `${dir}/api.conf:/etc/nginx/conf.d/z-api.conf:ro`,
      '--volume', `${dir}/html:/usr/share/nginx/html:ro`, data.versions.images.nginx,
    );
    assert.equal(run.status, 0, run.stderr);
    id = run.stdout.trim();
    await sleep(2000);
    const address = docker('port', id, '80').stdout.trim().split('\n')[0];
    const headers = (url, ...args) => {
      const r = spawnSync('curl', ['-sS', '-o', '/dev/null', '-D', '-', '--http1.0', ...args, `http://${address}${url}`], { encoding: 'utf8', timeout: 20_000 });
      assert.match(r.stdout, /^HTTP\/1\.[01] 200/, `${url}: ${r.stdout}${r.stderr}${docker('logs', id).stderr}`);
      return r.stdout;
    };
    const gzip = ['-H', 'Accept-Encoding: gzip'];
    for (const url of ['/assets/a.js', '/assets/a.css', '/api/data']) {
      assert.match(headers(url, ...gzip), /^content-encoding: gzip/im, url);
      assert.match(headers(url, ...gzip), /^vary: accept-encoding/im, url);
    }
    for (const url of ['/assets/small.js', '/api/stream']) assert.doesNotMatch(headers(url, ...gzip), /^content-encoding/im, url);
    assert.doesNotMatch(headers('/assets/a.js'), /^content-encoding/im, 'a client that does not ask gets plain text');
  } finally {
    if (id) docker('rm', '--force', id);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
