import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const text = fs.readFileSync(path.join(root, '.github/workflows/reusable-app-screenshots.yml'), 'utf8').replace(/\r\n/g, '\n');
/** The text of one job, from its name to the next job. */
const job = (name) => new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  (?:#[^\\n]*\\n  )*[a-z-]+:\\n|$)`).exec(text)[1];

test('the job that runs the app has a read-only token, and the job that can write runs nothing from it (#1780)', () => {
  const shoot = job('shoot');
  assert.match(shoot, /npm ci/);
  assert.match(shoot, /contents: read/);
  assert.match(shoot, /persist-credentials: false/);
  assert.doesNotMatch(shoot, /: write|git push/);
  assert.match(shoot, /upload-artifact/);
  const push = job('push');
  assert.match(push, /contents: write/);
  assert.doesNotMatch(push, /\b(npm|npx|node|playwright)\b|container:/);
  assert.match(job('pull-request'), /needs\.push\.outputs\.changed == 'true'/);
});

const script = () => {
  const block = /id: commit\n[\s\S]*?run: \|\n([\s\S]*?)(?=\n\n {2}pull-request:)/.exec(text)[1];
  return block.replace(/^ {10}/gm, '');
};
const has = (command) => spawnSync(command, ['--version']).status === 0;
const png = Buffer.from('89504e470d0a1a0a00', 'hex');

test('the commit step takes PNG files only and follows removed images', { skip: !(has('bash') && has('git')) && 'bash or git not found' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shots-'));
  try {
    const repo = path.join(dir, 'repo');
    const remote = path.join(dir, 'remote.git');
    const write = (file, content) => {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), content);
    };
    const git = (cwd, ...args) => {
      const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout;
    };
    git(dir, 'init', '--quiet', '--bare', remote);
    git(dir, 'init', '--quiet', '--initial-branch=main', repo);
    write('repo/docs/screenshots/old.png', png);
    write('repo/docs/screenshots/README.md', 'kept\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '--quiet', '-m', 'start');
    git(repo, 'remote', 'add', 'origin', remote);
    write('shots/new screen.png', png);
    write('shots/README.md', 'changed by the run\n');
    write('shots/extra.yml', 'name: x\n');
    write('step.sh', script());
    const run = () => spawnSync('bash', ['-eo', 'pipefail', '../step.sh'], { cwd: repo, encoding: 'utf8', env: { ...process.env, SHOTS: '../shots', BRANCH: 'chore/readme-screenshots', GITHUB_OUTPUT: '../out' } });
    const done = run();
    assert.equal(done.status, 0, done.stderr);
    assert.equal(git(remote, 'show', '--name-status', '--format=', 'chore/readme-screenshots').trim().replace(/R\d+/, 'R'), 'R\tdocs/screenshots/old.png\tdocs/screenshots/new screen.png');
    assert.match(fs.readFileSync(path.join(dir, 'out'), 'utf8'), /changed=true/);
    write('shots/fake.png', 'not an image');
    assert.notEqual(run().status, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
