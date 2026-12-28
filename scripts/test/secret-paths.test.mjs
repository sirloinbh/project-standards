// Paths with a secret segment are logged masked by the app's nginx and the host proxy (#1823).
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { renderProxy } from '../lib/proxy.mjs';
import { loadAll } from '../lib/registry.mjs';
import { renderProfile } from '../lib/templates.mjs';
import { buildVars } from '../lib/vars.mjs';
import { SECRET_ACCESS_LOG, secretLogMaps } from '../lib/secret-paths.mjs';
import { appTargets, data, root } from './deploy-helpers.mjs';

const patterns = ['/api/share/:token', '/share/:token'];
const configured = data.projects.projects.filter((p) => p.service.secretPaths);

test('an app with service.secretPaths gets the masked log in its nginx.conf, and no other app changes', () => {
  assert.deepEqual(configured.map((p) => p.name), ['dev-career-portfolio']);
  assert.deepEqual(configured[0].service.secretPaths, patterns);
  for (const target of appTargets) {
    const name = target.project;
    const files = renderProfile({ root, profile: 'app', folders: ['common', 'deploy', 'app'], vars: buildVars(data, target, { centralSha: 'abcdef1234567' }) });
    const conf = files.find((f) => f.path === 'frontend/nginx.conf')?.content;
    if (name === 'dev-career-portfolio') {
      assert.ok(conf.includes(secretLogMaps(patterns)), name);
      assert.ok(conf.includes(`  root /usr/share/nginx/html;\n  ${SECRET_ACCESS_LOG}\n`), name);
    } else {
      assert.ok(conf, name);
      assert.doesNotMatch(conf, /access_log|masked_uri/, name);
      assert.ok(conf.includes('  root /usr/share/nginx/html;\n  location /api/ {'), name);
    }
  }
});

test('the host proxy masks the same paths in that app server and in the HTTP redirect only', () => {
  const conf = renderProxy(loadAll(root).data, { domain: 'example.com' }).find((f) => f.path === 'nginx/apps.conf').content;
  assert.ok(conf.includes(secretLogMaps(patterns)));
  assert.equal(conf.split(SECRET_ACCESS_LOG).length - 1, 2);
  const blocks = conf.split(/\n\n(?=# )/);
  assert.ok(blocks.find((b) => b.includes('server_name dev-career-portfolio.example.com;')).includes(SECRET_ACCESS_LOG));
});

test('a pattern without exactly one :name segment is refused', () => {
  for (const bad of ['/api/share', '/api/:a/:b', 'share/:token', '/a b/:token']) assert.throws(() => secretLogMaps([bad]), /secretPaths/, bad);
  assert.equal(secretLogMaps(undefined), '');
});

// GitHub's Ubuntu runners have nginx; elsewhere this is skipped.
const nginx = spawnSync('nginx', ['-v']).status === 0;
test('nginx writes the placeholder, not the token, for the request and the Referer', { skip: !nginx && 'nginx not found' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'secret-paths-'));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const log = path.join(dir, 'access.log');
  const temp = ['client_body', 'proxy', 'fastcgi', 'uwsgi', 'scgi'].map((t) => `${t}_temp_path ${dir}/${t};`).join('\n');
  const use = SECRET_ACCESS_LOG.replace('/var/log/nginx/access.log', log);
  const conf = path.join(dir, 'nginx.conf');
  fs.writeFileSync(conf, `daemon off;\npid ${dir}/pid;\nerror_log ${dir}/error.log;\nevents {}\nhttp {\n${temp}\n${secretLogMaps(patterns)}server {\n  listen 127.0.0.1:${port};\n  ${use}\n  location / { return 204; }\n}\n}\n`);
  const child = spawnSync('nginx', ['-t', '-p', dir, '-c', conf, '-e', `${dir}/error.log`], { encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  const server = spawn('nginx', ['-p', dir, '-c', conf, '-e', `${dir}/error.log`]);
  try {
    const get = (url, headers) =>
      new Promise((resolve, reject) => http.get({ host: '127.0.0.1', port, path: url, headers }, (res) => res.resume().on('end', resolve)).on('error', reject));
    for (let i = 0; ; i++) {
      try {
        await get('/api/share/TOKEN-ONE?x=1', { referer: 'https://a.example/share/TOKEN-TWO' });
        break;
      } catch (error) {
        if (i === 50) throw error;
        await sleep(100);
      }
    }
    await get('/API/Share/TOKEN-THREE/items', {});
    await get('/share/TOKEN-FOUR', {});
    await get('/api/share-links', {});
    await sleep(200);
    const text = fs.readFileSync(log, 'utf8');
    assert.doesNotMatch(text, /TOKEN-/);
    assert.match(text, /"GET \/api\/share\/\[token\]\?x=1 HTTP\/1\.1" 204 .* "https:\/\/a\.example\/share\/\[token\]"/);
    assert.match(text, /"GET \/API\/Share\/\[token\]\/items /);
    assert.match(text, /"GET \/share\/\[token\] /);
    assert.match(text, /"GET \/api\/share-links /);
  } finally {
    server.kill('SIGQUIT');
    await new Promise((resolve) => server.on('exit', resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
