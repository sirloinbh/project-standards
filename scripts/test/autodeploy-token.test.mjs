// A rejected ops token does not stop the deploys (#1809). The fake GitHub refuses any call that carries a token.
import assert from 'node:assert/strict';
import test from 'node:test';
import { autodeployFixture, skipAutodeploy as skip } from './autodeploy-fixture.mjs';

const github = (code, anonymous) => `
token=$(cat)
while [ $# -gt 0 ]; do case "$1" in -D) hdr=$2; shift ;; *actions/runs*) runs=1 ;; esac; shift; done
[ -n "\${runs:-}" ] || exit 22
echo "\${token:+token}" >> "$(dirname "$0")/../app/calls"
if [ -n "$token" ]; then printf 'HTTP/2 ${code} \\r\\n\\r\\n' > "$hdr"; echo "curl: (22) The requested URL returned error: ${code}" >&2; exit 22; fi
${anonymous}`;
const answer = (run) => `printf 'HTTP/2 200 \\r\\n\\r\\n' > "$hdr"; echo '{"workflow_runs":[${run}]}'`;
const GREEN = answer('{"status":"completed","conclusion":"success","event":"push"}');
const env = { FAKE_OPS_TOKEN: 'expired-token-value' };

for (const code of [401, 403]) {
  test(`with a token refused with ${code}, a green commit is still deployed and the signal names the token`, { skip }, () => {
    const app = autodeployFixture(github(code, GREEN));
    try {
      const r = app.run(env);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(app.read('deployed-commits').trim(), app.commit);
      assert.equal(app.read('calls'), 'token\n\n', 'one call with the token, one without');
      assert.match(app.read('signals'), new RegExp(`^ping deploy ok deployed [0-9a-f]{12} \\(ops token rejected \\(HTTP ${code}\\): replace /sirloinbh/shared/github-ops-token\\)$`, 'm'));
      assert.match(r.stdout, new RegExp(`ops token rejected \\(HTTP ${code}\\)`));
      assert.doesNotMatch(r.stdout + r.stderr + app.read('signals'), /expired-token-value/);
    } finally {
      app.clean();
    }
  });
}

test('when the call without the token fails too, the fail signal names the token', { skip }, () => {
  const app = autodeployFixture(github(401, `printf 'HTTP/2 404 \\r\\n\\r\\n' > "$hdr"; exit 22`));
  try {
    const r = app.run(env);
    assert.equal(r.status, 0, r.stderr);
    assert.match(app.read('signals'), /^ping deploy fail could not read the CI state of [0-9a-f]{12} from GitHub \(ops token rejected \(HTTP 401\)/m);
    assert.equal(app.read('deployed-commits'), null);
  } finally {
    app.clean();
  }
});

test('another error with the token, such as a 500, is not retried and does not blame the token', { skip }, () => {
  const app = autodeployFixture(github(500, GREEN));
  try {
    app.run(env);
    assert.equal(app.read('calls'), 'token\n');
    assert.match(app.read('signals'), /^ping deploy fail could not read the CI state of [0-9a-f]{12} from GitHub$/m);
  } finally {
    app.clean();
  }
});
