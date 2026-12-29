// The app CI starts the web image with the production limits of compose.yaml (#1854).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { renderProfile } from '../lib/templates.mjs';
import { buildVars } from '../lib/vars.mjs';
import { appTargets, data, root } from './deploy-helpers.mjs';

const workflow = fs.readFileSync(path.join(root, '.github/workflows/reusable-app-ci.yml'), 'utf8').replaceAll('\r\n', '\n');
const step = workflow.match(/\n {6}- name: Start the web container with the limits of compose\.yaml\n[\s\S]*?\n {8}run: \|\n((?: {10}.*\n)+)/)?.[1].replace(/^ {10}/gm, '');

test('the step runs right after the web image is built, and before the backend image', () => {
  const at = (text) => workflow.indexOf(text);
  assert.ok(step);
  assert.ok(at('-t web-ci -f frontend/Dockerfile .') < at('- name: Start the web container'));
  assert.ok(at('- name: Start the web container') < at('-f backend/Dockerfile .'));
  assert.doesNotMatch(step, /\$\{\{/);
});

const docker = (...args) => spawnSync('docker', args, { encoding: 'utf8', timeout: 180_000 });
const ready = docker('info', '--format', '{{.OSType}}').stdout?.trim() === 'linux' && spawnSync('jq', ['--version']).status === 0;

test('it passes for the managed nginx.conf and fails when nginx cannot start, serve or write', { skip: !ready && 'docker or jq not available' }, () => {
  const target = appTargets[0];
  const vars = buildVars(data, target, { centralSha: 'abcdef1234567' });
  const nginx = renderProfile({ root, profile: 'app', folders: ['app'], vars }).find((f) => f.path === 'frontend/nginx.conf').content;
  const scaffold = fs.readFileSync(path.join(root, 'scaffold/app/compose.yaml'), 'utf8').replace(/\{\{([\w.]+)\}\}/g, (_, key) => key.split('.').reduce((v, k) => v[k], vars));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-container-ci-'));
  const run = (conf, compose = scaffold) => {
    fs.writeFileSync(path.join(dir, 'default.conf'), conf);
    fs.writeFileSync(path.join(dir, 'compose.yaml'), compose);
    fs.writeFileSync(path.join(dir, 'Dockerfile'), `FROM ${data.versions.images.nginx}\nCOPY default.conf /etc/nginx/conf.d/default.conf\nRUN chmod 644 /etc/nginx/conf.d/default.conf\n`);
    const built = docker('build', '-t', 'web-ci', dir);
    assert.equal(built.status, 0, built.stderr);
    return spawnSync('bash', ['-c', step], { cwd: dir, encoding: 'utf8', timeout: 120_000 });
  };
  try {
    const good = run(nginx);
    assert.equal(good.status, 0, `${good.stdout}\n${good.stderr}`);
    assert.match(good.stdout, /limits: --read-only --tmpfs=\/var\/cache\/nginx --tmpfs=\/run --tmpfs=\/tmp --cap-drop=ALL --cap-add=CHOWN .*--security-opt=no-new-privileges:true/);
    assert.notEqual(run(nginx.replace('gzip on;', 'gzip maybe;')).status, 0, 'a config nginx rejects');
    assert.notEqual(run(nginx.replace('root /usr/share/nginx/html;', 'root /nowhere;')).status, 0, 'no page to serve');
    assert.notEqual(run(nginx, scaffold.replace('tmpfs: [/var/cache/nginx, /run, /tmp]', 'tmpfs: [/tmp]')).status, 0, 'nginx needs a path that the limits close');
    const none = run(nginx, 'services:\n  api:\n    image: x\n');
    assert.equal(none.status, 1);
    assert.match(none.stdout, /::error::compose\.yaml has no service named web/);
  } finally {
    docker('image', 'rm', '--force', 'web-ci');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
