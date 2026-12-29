// dependabot-auto-merge.yml starts in public repos and leaves a CI run on main after its merge (ADR-0037, #1777).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { root } from './deploy-helpers.mjs';
import { inlineReusable } from '../lib/inline-ci.mjs';

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
const workflow = read('templates/app/.github/workflows/dependabot-auto-merge.yml');

test('the workflow is the same for apps and services, runs on pull_request and may start CI', () => {
  assert.equal(read('templates/service/.github/workflows/dependabot-auto-merge.yml'), workflow);
  assert.match(workflow, /^on: pull_request$/m, 'a public repo does not start pull_request_target');
  assert.match(workflow, /^permissions:\n {2}contents: write\n {2}pull-requests: write\n {2}actions: write/m);
  assert.match(workflow, /if: github\.event\.pull_request\.user\.login == 'dependabot\[bot\]'/);
  assert.doesNotMatch(workflow, /actions\/checkout/);
});

test('every ci.yml can be started by hand, and such a run on main pushes the images', () => {
  for (const kind of ['app', 'service']) {
    assert.match(read(`templates/${kind}/.github/workflows/ci.yml.tmpl`), /^on:(.*\bworkflow_dispatch\]|[\s\S]*?\n {2}workflow_dispatch:)$/m);
    assert.match(read(`.github/workflows/reusable-${kind}-ci.yml`), /inputs\.push-images && github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/);
  }
  const inlined = inlineReusable(read('.github/workflows/reusable-app-ci.yml'), { 'node-version': '24', 'npm-version': '11', 'postgres-image': 'x', 'db-name': 'x', 'push-images': true, 'image-prefix': 'x' });
  assert.match(inlined, /^on:\n {2}push:\n {4}branches: \[main\]\n {2}pull_request:\n {2}workflow_dispatch:\n/m);
});

// The merge step with a fake gh: `states` are the answers to `gh pr view`, one per call; auto says whether auto-merge exists.
function merge({ states, auto = true }) {
  const step = /name: Merge patch and minor updates after CI[\s\S]*?\n {8}run: \|\n([\s\S]*?)\n {8}env:/.exec(workflow)[1].replace(/^ {10}/gm, '');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dependabot-merge-'));
  try {
    fs.writeFileSync(path.join(dir, 'step.sh'), `set -e
sleep() { :; }
gh() {
  echo "gh $*" >> calls
  case "$*" in
    'pr merge --auto'*) return ${auto ? 0 : 1} ;;
    'pr view'*) sed -n "$(grep -c '^gh pr view' calls)p" states ;;
    'pr checks'*) echo ok ;;
  esac
}
${step}
`);
    fs.writeFileSync(path.join(dir, 'states'), states.map((s) => `${s}\n`).join(''));
    const r = spawnSync('bash', ['step.sh'], { cwd: dir, encoding: 'utf8', env: { ...process.env, PR_URL: 'https://x/pull/1', REPO: 'o/r' } });
    assert.equal(r.status, 0, r.stderr);
    return { out: r.stdout, started: fs.readFileSync(path.join(dir, 'calls'), 'utf8').split('\n').filter((l) => l === 'gh workflow run ci.yml --repo o/r --ref main').length };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const skip = spawnSync('bash', ['--version']).status !== 0 && 'bash not found';

test('CI on main starts once, after the merge happened', { skip }, () => {
  assert.equal(merge({ states: ['OPEN', 'OPEN', 'MERGED'] }).started, 1);
  assert.equal(merge({ states: [], auto: false }).started, 1, 'the private-repo path merges here and starts it too');
});

test('a closed or unmerged PR starts no CI, and a late merge is announced', { skip }, () => {
  assert.equal(merge({ states: ['OPEN', 'CLOSED'] }).started, 0);
  const late = merge({ states: Array(80).fill('OPEN') });
  assert.equal(late.started, 0);
  assert.match(late.out, /::warning::The PR was not merged within 40 minutes/);
});
