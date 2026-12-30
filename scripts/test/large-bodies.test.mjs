// The restore paths take a large body in the app's nginx and the host proxy, and nothing else does (#1821).
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { checkBodyLimits, declaredBodyLimits, nginxBodyLimits } from '../lib/body-limits.mjs';
import { renderProxy } from '../lib/proxy.mjs';
import { renderProfile } from '../lib/templates.mjs';
import { buildVars } from '../lib/vars.mjs';
import { appTargets, data, root } from './deploy-helpers.mjs';

const expected = {
  'workout-memo': [3, [['/api/backup/preview', 11], ['/api/backup/restore', 11]]],
  'life-journal': [6, [['/api/restore', 100]]],
  'money-ledger': [9, [['/api/backup/restore', 100]]],
  'plan-routine': [1, [['/api/export/import', 50]]],
  'dev-career-portfolio': [6, [['/api/data/import', 100]]],
  'cert-manager': [6, [['/api/data-transfer/import', 64]]],
  'mock-trading': [1, [['/api/backup/restore', 30]]],
};
const appConf = Object.fromEntries(
  appTargets.map((target) => {
    const files = renderProfile({ root, profile: 'app', folders: ['app'], vars: buildVars(data, target, { centralSha: 'abcdef1234567' }) });
    return [target.project, files.find((f) => f.path === 'frontend/nginx.conf').content];
  }),
);
const hostConf = renderProxy(data, { domain: 'example.com' }).find((f) => f.path === 'nginx/apps.conf').content;
const hostBlock = (name) => hostConf.split(/\n\n(?=# )/).find((b) => b.includes(`server_name ${name}.example.com;`));
const location = (conf, name) => conf.match(new RegExp(`\\n {2}location ${name.replaceAll('/', '\\/')} \\{\\n([\\s\\S]*?)\\n {2}\\}`))?.[1];

test('each restore path gets its limit in the app nginx and on the host proxy, and the other paths stay small', () => {
  for (const { project: name } of appTargets) {
    const [api, large] = expected[name] ?? [undefined, []];
    for (const conf of [appConf[name], hostBlock(name)]) {
      assert.equal((conf.match(/proxy_request_buffering off;/g) ?? []).length, large.length, name);
      for (const [route, mb] of large) {
        const block = location(conf, `= ${route}`);
        assert.match(block, new RegExp(`client_max_body_size ${mb + 1}m;`), `${name} ${route}`);
        assert.match(block, /proxy_request_buffering off;\n {4}proxy_http_version 1\.1;/);
        assert.match(block, /proxy_read_timeout 300s;\n {4}proxy_send_timeout 300s;/);
      }
    }
    if (api) assert.deepEqual(nginxBodyLimits(appConf[name]), { api, large: large.map(([route, mb]) => ({ path: route, mb })) });
  }
});

test('a restore location has every directive of the /api/ location except the body limit', () => {
  const lines = (block) => block.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !/^(client_max_body_size|proxy_request_buffering|proxy_http_version) /.test(l));
  for (const [name, [, large]] of Object.entries(expected))
    for (const [route] of large) assert.deepEqual(lines(location(appConf[name], `= ${route}`)), lines(location(appConf[name], '/api/')), `${name} ${route}`);
});

test('the check compares the limits in the code with nginx', () => {
  const conf = appConf['money-ledger'];
  const source = (text, file = 'backend/src/a.ts') => ({ file, text });
  const problems = (...texts) => checkBodyLimits(texts.map((t, i) => source(t, `backend/src/${i}.ts`)), conf).problems;
  assert.deepEqual(problems("app.use(express.json({ limit: '256kb' }));", 'const max = 8 * 1024 * 1024;\nexpress.raw({ type: () => true, limit: max })', "express.json({ limit: '100mb' })"), []);
  assert.match(problems("const restoreLimit = '400mb';\nrouter.use(express.json({ limit: restoreLimit }));")[0], /^backend\/src\/0\.ts:2: the API accepts 400 MB, but nginx allows 9 MB on \/api\/, 100 MB on \/api\/backup\/restore/);
  assert.equal(problems("express.raw({ limit: '20mb' })").length, 1, 'a route between the two limits is not covered by the restore path');
  assert.equal(problems("import multer from 'multer';\nmulter({ limits: { fileSize: 20 * 1024 * 1024, files: 1 } })").length, 1);
});

test('the check reads the ways the apps write a limit, and warns when it cannot', () => {
  const read = (...texts) => declaredBodyLimits(texts.map((text, i) => ({ file: `${i}.ts`, text }))).map((d) => d.bytes);
  const MB = 1024 * 1024;
  assert.deepEqual(read('const LIMIT_MB = 100;\nconst LIMIT = `${LIMIT_MB}mb`;\nexpress.json({ limit: LIMIT })'), [100 * MB]);
  assert.deepEqual(read('const max = 10 * 1024 * 1024;\nexpress.json({ limit: max + 64 * 1024 })'), [10 * MB + 64 * 1024]);
  assert.deepEqual(read('export const max = 5_000_000;', 'express.raw({ type: () => true, limit: max })'), [5_000_000], 'a constant from another file');
  assert.deepEqual(read("//   app.use(express.json({ limit: '256kb' }));", 'express.json()'), []);
  assert.deepEqual(read('express.json({ limit: options.limit })', 'const limit = 5;\nexpress.json({ limit })', 'const a = a;\nexpress.json({ limit: a })'), [null, 5, null]);
  assert.match(checkBodyLimits([{ file: 'a.ts', text: 'express.json({ limit: options.limit })' }], '').warnings[0], /options\.limit cannot be read/);
});

// GitHub's Ubuntu runners have nginx; elsewhere this is skipped. Both real locations run here in a chain, as on the
// server: host proxy -> app nginx -> API. The API checks the sign-in before it reads the body, as the apps do.
const nginx = spawnSync('nginx', ['-v']).status === 0;
test('a restore without a sign-in gets its 401 before the body arrives, and nginx stores nothing', { skip: !nginx && 'nginx not found' }, async () => {
  const MB = 1024 * 1024;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'large-bodies-'));
  // Below 32768, where Linux takes the ports of outgoing connections from.
  const base = 20000 + Math.floor(Math.random() * 12000);
  const [host, app, api] = [base, base + 1, base + 2];
  const server = http.createServer((req, res) => {
    if (req.headers.authorization !== 'test') return void res.writeHead(401).end('{"error":"Sign in"}');
    let size = 0;
    req.on('data', (chunk) => (size += chunk.length)).on('end', () => res.writeHead(200).end(String(size)));
  });
  await new Promise((resolve) => server.listen(api, '127.0.0.1', resolve));
  const project = data.projects.projects.find((p) => p.name === 'plan-routine');
  const blocks = (conf) => conf.match(/\n {2}location (?:= )?\/api\/\S* \{\n[\s\S]*?\n {2}\}/g).join('');
  // plan-routine has no /api/ block on the host proxy, so `location /` answers its other paths there.
  const hostLocations = blocks(hostBlock('plan-routine')) + hostBlock('plan-routine').match(/\n {2}location \/ \{\n[\s\S]*?\n {2}\}/)[0];
  const temp = ['client_body', 'proxy', 'fastcgi', 'uwsgi', 'scgi'].map((t) => `${t}_temp_path ${dir}/${t};`).join('\n');
  const conf = path.join(dir, 'nginx.conf');
  fs.writeFileSync(
    conf,
    `daemon off;\npid ${dir}/pid;\nerror_log ${dir}/error.log warn;\nevents {}\nhttp {\naccess_log off;\n${temp}
limit_req_zone $binary_remote_addr zone=api:1m rate=100r/s;\nmap $http_x_request_id $api_request_id { default $http_x_request_id; "" $request_id; }
server { listen 127.0.0.1:${host};${hostLocations.replaceAll(`127.0.0.1:${project.ports.web}`, `127.0.0.1:${app}`)}\n}
server { listen 127.0.0.1:${app};${blocks(appConf['plan-routine']).replaceAll(`api:${project.ports.api}`, `127.0.0.1:${api}`)}\n}\n}\n`,
  );
  const args = ['-p', dir, '-c', conf, '-e', `${dir}/error.log`];
  const checked = spawnSync('nginx', ['-t', ...args], { encoding: 'utf8' });
  assert.equal(checked.status, 0, checked.stderr);
  const child = spawn('nginx', args);
  const errors = () => fs.readFileSync(path.join(dir, 'error.log'), 'utf8');
  // Sends the headers and only the first `sent` bytes of a body of `length` bytes; resolves with the status line.
  const request = (route, length, sent, headers = '') =>
    new Promise((resolve, reject) => {
      const socket = net.connect(host, '127.0.0.1', () => {
        socket.write(`POST ${route} HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: ${length}\r\n${headers}\r\n`);
        socket.write(Buffer.alloc(sent, 32));
      });
      let text = '';
      socket.setTimeout(10_000, () => socket.destroy(new Error(`no answer for ${route}`)));
      socket.on('data', (chunk) => {
        text += chunk;
        if (!text.includes('\r\n\r\n')) return;
        const status = Number(text.split(' ')[1]);
        setTimeout(() => (socket.destroy(), resolve({ status, text })), 200);
      });
      socket.on('error', reject);
    });
  try {
    for (let i = 0; ; i++) {
      try {
        await request('/api/health', 0, 0);
        break;
      } catch (error) {
        if (i === 50) throw error;
        await sleep(100);
      }
    }
    // Only 1 MB of 40 MB is ever sent: an nginx that stores the body first would wait and never answer.
    assert.equal((await request('/api/export/import', 40 * MB, MB)).status, 401);
    // The API answers while nginx still sends the body. A closed connection there turned most of these into a 502 (#1911).
    for (const [route, size] of [['/api/export/import', 3 * MB], ['/api/plans', 900 * 1024]]) {
      const answers = await Promise.all(Array.from({ length: 30 }, () => request(route, size, size)));
      assert.deepEqual([...new Set(answers.map((a) => a.status))], [401], `${route}\n${errors().slice(-2000)}`);
    }
    const restored = await request('/api/export/import', 40 * MB, 40 * MB, 'Authorization: test\r\n');
    assert.equal(restored.status, 200);
    assert.match(restored.text, new RegExp(`\r\n${40 * MB}`), 'the whole body reached the API');
    assert.equal((await request('/api/export/import', 52 * MB, 0)).status, 413, 'over the limit of this path');
    assert.equal((await request('/api/plans', 2 * MB, 0)).status, 413, 'the other paths keep 1 MB');
    assert.doesNotMatch(errors(), /client request body is buffered.*export\/import/);
  } finally {
    child.kill('SIGQUIT');
    await new Promise((resolve) => child.on('exit', resolve));
    server.closeAllConnections();
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
