// A commit whose CI never starts or never ends stops looking healthy after a while (#1777).
import assert from 'node:assert/strict';
import test from 'node:test';
import { autodeployFixture, skipAutodeploy as skip } from './autodeploy-fixture.mjs';

for (const [name, runs] of [
  ['no run at all', '[]'],
  ['a run that never ends', '[{"status":"in_progress","conclusion":null,"event":"push"}]'],
]) {
  test(`${name} is a normal wait first and a fail signal after the limit`, { skip }, () => {
    const app = autodeployFixture(`echo '{"workflow_runs":${runs}}'`);
    try {
      let r = app.run();
      assert.equal(r.status, 0, r.stderr);
      assert.match(app.read('signals'), /^ping deploy ok waiting for CI of [0-9a-f]{12}$/m);
      assert.match(app.read('.autodeploy-pending'), new RegExp(`^${app.commit} \\d+\n$`));

      app.remove('signals');
      app.write('.autodeploy-pending', `${app.commit} ${Math.floor(Date.now() / 1000) - 3700}\n`);
      r = app.run();
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /no finished CI for [0-9a-f]{12} for too long/);
      assert.match(app.read('signals'), /^ping deploy fail no finished CI for [0-9a-f]{12} after 6\d minutes/m);
      assert.doesNotMatch(app.read('signals'), /ping deploy ok/);

      // The time of another commit does not count, and neither does a damaged file.
      for (const text of [`${'0'.repeat(40)} 1\n`, `${app.commit} soon\n`]) {
        app.remove('signals');
        app.write('.autodeploy-pending', text);
        app.run();
        assert.match(app.read('signals'), /^ping deploy ok waiting for CI/m);
      }
    } finally {
      app.clean();
    }
  });
}

test('a run started by hand on main (workflow_dispatch) deploys the commit and clears the waiting time', { skip }, () => {
  const app = autodeployFixture(`echo '{"workflow_runs":[{"status":"completed","conclusion":"success","event":"workflow_dispatch"}]}'`);
  try {
    app.write('.autodeploy-pending', `${app.commit} 1\n`);
    const r = app.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(app.read('deployed-commits').trim(), app.commit);
    assert.equal(app.read('.autodeploy-pending'), null);
  } finally {
    app.clean();
  }
});
