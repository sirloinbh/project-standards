// Lighthouse CI trial (#280): only apps with features.lighthouse get lighthouserc.json, and the CI step only warns.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('lighthouserc measures the built frontend and every assertion is a warning', () => {
  const { ci } = JSON.parse(read('templates/lighthouse/lighthouserc.json'));
  assert.equal(ci.collect.staticDistDir, './frontend/dist');
  const assertions = Object.entries(ci.assert.assertions);
  assert.deepEqual(assertions.map(([k]) => k).sort(), ['categories:accessibility', 'categories:best-practices', 'categories:performance']);
  for (const [name, [level, { minScore }]] of assertions) {
    assert.equal(level, 'warn', `${name} must not fail CI`);
    assert.ok(minScore > 0 && minScore <= 1, name);
  }
  // Reports stay in the job (artifact), never on a public upload server.
  assert.equal(ci.upload.target, 'filesystem');
});

// #568: apps join this list when @lhci/cli is installed in them and their sync PR is ready.
test('only apps with @lhci/cli installed turn it on, and the feature maps to the template folder', () => {
  const { projects } = JSON.parse(read('registry/projects.json'));
  assert.deepEqual(projects.filter((p) => p.features.lighthouse).map((p) => p.name), ['workout-memo', 'study-log', 'health-log', 'life-journal', 'money-ledger', 'cert-manager', 'plan-routine', 'dev-career-portfolio', 'mock-trading', 'news-digest', 'home', 'job-hunt']);
  const sync = JSON.parse(read('sync.config.json'));
  assert.equal(sync.profiles.app.featureTemplates.lighthouse, 'lighthouse');
});

test('the shared app CI runs Lighthouse only with lighthouserc.json and never fails on it', () => {
  const ci = read('.github/workflows/reusable-app-ci.yml');
  const step = ci.slice(ci.indexOf('name: Accessibility and performance scores'), ci.indexOf('name: Deploy script syntax check'));
  assert.match(step, /if: hashFiles\('lighthouserc\.json'\) != ''/);
  assert.match(step, /node_modules\/\.bin\/lhci autorun \|\| echo "::warning title=Lighthouse CI::/);
  assert.match(step, /if: always\(\) && steps\.lighthouse\.outcome != 'skipped'/);
});
