import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { lastWorkflowCommit } from '../sync.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

// The callers pin to the last commit that changed a reusable workflow. The screenshots workflow was left out of that list, so a fix to it
// never reached the callers' pin (#1304): the pin has to be at or after the last commit that changed it.
test('the workflow pin is not older than the last change to the screenshots workflow', (t) => {
  let shallow;
  try {
    shallow = git('rev-parse', '--is-shallow-repository') === 'true';
  } catch {
    shallow = true;
  }
  if (shallow) {
    t.skip('needs the full git history');
    return;
  }
  const pin = lastWorkflowCommit('HEAD');
  const screenshots = git('log', '-1', '--format=%H', 'HEAD', '--', '.github/workflows/reusable-app-screenshots.yml');
  if (!screenshots) return;
  execFileSync('git', ['merge-base', '--is-ancestor', screenshots, pin], { cwd: root });
  assert.ok(pin);
});
