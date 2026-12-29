// A throwaway app checkout with a fake curl, to run the rendered deploy/autodeploy.sh against (autodeploy-*.test.mjs).
// Not a test file itself, so `node --test scripts/test/*.test.mjs` does not run it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { has, rendered } from './deploy-helpers.mjs';

const posix = (p) => p.split(path.sep).join('/');
// Windows PCs often have only `python`.
const python = has('python3') ? 'python3' : has('python') ? 'python' : null;
export const skipAutodeploy = !(has('bash') && has('git') && python) && 'bash, git or python not found';

/** `curl` is the body of the fake curl. run(env) runs the script once; read(name) returns a file of the app folder or null. */
export function autodeployFixture(curl) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autodeploy-'));
  const git = (cwd, ...args) => {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
    if (r.status !== 0) throw new Error(r.stderr);
    return r.stdout.trim();
  };
  const origin = path.join(dir, 'origin.git');
  const work = path.join(dir, 'app');
  const bin = path.join(dir, 'bin');
  git(dir, 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'clone', '-q', posix(origin), posix(work));
  fs.mkdirSync(path.join(work, 'deploy'));
  fs.mkdirSync(bin);
  const write = (name, text) => fs.writeFileSync(path.join(work, name), text);
  write('deploy/notify.sh', '#!/bin/bash\necho "$*" >> "$(dirname "$0")/../signals"\n');
  write('deploy/remote-deploy.sh', '#!/bin/bash\necho "$2" >> deployed-commits\n');
  write('deploy/ssm-get.sh', '#!/bin/bash\n[ -z "${FAKE_OPS_TOKEN:-}" ] || printf %s "$FAKE_OPS_TOKEN"\n');
  git(work, 'add', '.');
  git(work, 'commit', '-q', '-m', 'first');
  git(work, 'push', '-q', 'origin', 'HEAD:main');
  fs.writeFileSync(path.join(bin, 'curl'), `#!/bin/bash\n${curl}\n`, { mode: 0o755 });
  // The lock is not under test here, and Git Bash on Windows has no flock.
  fs.writeFileSync(path.join(bin, 'flock'), '#!/bin/bash\nexit 0\n', { mode: 0o755 });
  if (python !== 'python3') fs.writeFileSync(path.join(bin, 'python3'), `#!/bin/bash\nexec ${python} "$@"\n`, { mode: 0o755 });
  const pathVar = process.platform === 'win32' ? `${posix(bin).replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)}:$PATH` : `${bin}:$PATH`;
  const script = path.join(dir, 'autodeploy.sh');
  const text = rendered['study-log']['deploy/autodeploy.sh'];
  fs.writeFileSync(script, `export PATH="${pathVar}"\n${text.replace(/^app=.*$/m, `app=${posix(work)}`).replace('/run/lock/apps-deploy.lock', `${posix(dir)}/lock`).replace('/run/lock/apps-deploy.holder', `${posix(dir)}/holder`)}`);
  return {
    commit: git(work, 'rev-parse', 'HEAD'),
    write,
    read: (name) => (fs.existsSync(path.join(work, name)) ? fs.readFileSync(path.join(work, name), 'utf8') : null),
    remove: (name) => fs.rmSync(path.join(work, name), { force: true }),
    run: (env = {}) => spawnSync('bash', [posix(script)], { encoding: 'utf8', env: { ...process.env, ...env } }),
    clean: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}
