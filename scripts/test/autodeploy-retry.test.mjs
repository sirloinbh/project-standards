// A deploy that failed before it changed a container is tried again, any other failure marks the commit (#1825).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { autodeployFixture, skipAutodeploy as skip } from './autodeploy-fixture.mjs';
import { has, rendered } from './deploy-helpers.mjs';

const GREEN = `echo '{"workflow_runs":[{"status":"completed","conclusion":"success","event":"push"}]}'`;
const deployExits = (code) => `#!/bin/bash\necho "$2" >> deployed-commits\necho "could not read KEY from SSM" >&2\nexit ${code}\n`;

test('exit code 75 is tried again on the next run and then deploys the same commit without manual steps', { skip }, () => {
  const app = autodeployFixture(GREEN);
  try {
    app.write('deploy/remote-deploy.sh', deployExits(75));
    let r = app.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(app.read('.autodeploy-failed'), null);
    assert.equal(app.read('.autodeploy-tries'), `${app.commit} 1\n`);
    assert.match(app.read('signals'), /^ping deploy ok deploy of [0-9a-f]{12} failed before it changed a container \(try 1 of 3\)/m);

    app.write('deploy/remote-deploy.sh', deployExits(0));
    r = app.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(app.read('deployed-commits'), `${app.commit}\n${app.commit}\n`);
    assert.equal(app.read('.autodeploy-tries'), null);
    assert.match(app.read('signals'), /^ping deploy ok deployed /m);
  } finally {
    app.clean();
  }
});

test('the third failure in a row marks the commit; tries of another commit do not count', { skip }, () => {
  const app = autodeployFixture(GREEN);
  try {
    app.write('deploy/remote-deploy.sh', deployExits(75));
    app.write('.autodeploy-tries', `${'0'.repeat(40)} 2\n`);
    assert.equal(app.run().status, 0);
    assert.equal(app.run().status, 0);
    assert.equal(app.read('.autodeploy-failed'), null);
    assert.equal(app.run().status, 1);
    assert.equal(app.read('.autodeploy-failed'), `${app.commit.slice(0, 12)}\n`);
    assert.equal(app.read('.autodeploy-tries'), null);
    assert.match(app.read('signals'), /^ping deploy fail deploy of [0-9a-f]{12} failed\. Last lines/m);
    assert.match(app.read('signals'), /could not read KEY from SSM/);
  } finally {
    app.clean();
  }
});

test('any other failure marks the commit at once', { skip }, () => {
  const app = autodeployFixture(GREEN);
  try {
    app.write('deploy/remote-deploy.sh', deployExits(1));
    assert.equal(app.run().status, 1);
    assert.equal(app.read('.autodeploy-failed'), `${app.commit.slice(0, 12)}\n`);
    assert.equal(app.read('.autodeploy-tries'), null);
  } finally {
    app.clean();
  }
});

test('remote-deploy.sh exits with 75 only while no container has changed', { skip: !has('bash') && 'bash not found' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'untouched-'));
  const posix = (p) => p.split(path.sep).join('/');
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  fs.mkdirSync(path.join(dir, 'deploy'));
  const log = path.join(dir, 'log');
  fs.writeFileSync(path.join(bin, 'git'), '#!/bin/bash\nif [ "$1" = fetch ] && [ "$FAIL" = fetch ]; then exit 128; fi\nif [ "$1" = rev-parse ]; then echo abc123def456; fi\n', { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'docker'), '#!/bin/bash\necho "$*" >> "$FAKE_LOG"\nif [ "$*" = "compose up -d --wait db" ] && [ "$FAIL" = up ]; then exit 1; fi\n', { mode: 0o755 });
  fs.writeFileSync(path.join(dir, '.env'), 'SECRETS_AWS_ACCESS_KEY_ID=fake\n');
  fs.writeFileSync(path.join(dir, '.env.example'), '# @desc Needed @required @ssm=/sirloinbh/shared/needed\nNEEDED=\n');
  fs.writeFileSync(path.join(dir, 'compose.yaml'), 'services: {}\n');
  fs.writeFileSync(path.join(dir, 'deploy/ssm-get.sh'), 'if [ "$FAIL" = ssm ]; then exit 1; fi\nprintf value\n');
  const pathVar = process.platform === 'win32' ? `${posix(bin).replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)}:$PATH` : `${bin}:$PATH`;
  const script = path.join(dir, 'run.sh');
  fs.writeFileSync(script, `export PATH="${pathVar}"\n${rendered['study-log']['deploy/remote-deploy.sh'].replace('cd /opt/study-log', `cd '${posix(dir)}'`)}`);
  const run = (fail) => {
    fs.writeFileSync(log, '');
    const r = spawnSync('bash', [posix(script), 'deploy', 'main'], { encoding: 'utf8', env: { ...process.env, APPS_DEPLOY_LOCKED: '1', FAKE_LOG: posix(log), FAIL: fail } });
    return { ...r, started: /compose up/.test(fs.readFileSync(log, 'utf8')) };
  };
  try {
    for (const early of ['fetch', 'ssm']) {
      const r = run(early);
      assert.equal(r.status, 75, `${early}: ${r.stderr}`);
      assert.match(r.stderr, /the deploy failed before it changed a container/);
      assert.equal(r.started, false, early);
    }
    const late = run('up');
    assert.equal(late.started, true);
    assert.equal(late.status, 1, late.stderr);
    assert.doesNotMatch(late.stderr, /before it changed a container/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
