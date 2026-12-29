// A shared service can ask for a PostgreSQL in its CI (#1826).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { checkAll, loadAll } from '../lib/registry.mjs';
import { renderProfile } from '../lib/templates.mjs';
import { buildVars } from '../lib/vars.mjs';
import { data, has, root } from './deploy-helpers.mjs';

const workflow = fs.readFileSync(path.join(root, '.github/workflows/reusable-service-ci.yml'), 'utf8').replaceAll('\r\n', '\n');
const target = data.sync.targets.find((t) => t.repo === 'sirloinbh/shared-billing');
const caller = (ci) => {
  const copy = structuredClone(data);
  const service = copy.projects.sharedServices.find((s) => s.name === 'shared-billing');
  delete service.ci;
  if (ci) service.ci = ci;
  const files = renderProfile({ root, profile: 'service', folders: copy.sync.profiles.service.templates, vars: buildVars(copy, target, { centralSha: 'abcdef1234567' }) });
  return files.find((f) => f.path === '.github/workflows/ci.yml').content;
};

test('the caller asks for the pinned image only when the registry says so', () => {
  assert.match(caller(), /\n {6}postgres-image: ''\n {6}migration-check: false\n/);
  assert.ok(caller({ postgres: true }).includes(`\n      postgres-image: '${data.versions.images.postgres}'\n      migration-check: false\n`));
  assert.match(caller({ postgres: true, migration: true }), /\n {6}migration-check: true\n/);
});

test('the tests get TEST_DATABASE_URL only with an image, and the migration runs twice on an empty database', () => {
  const verify = workflow.slice(workflow.indexOf('\n  verify:'), workflow.indexOf('\n  docker-build:'));
  assert.match(verify, /\n {4}services:\n {6}postgres:\n {8}image: \$\{\{ inputs\.postgres-image \}\}\n/);
  const step = (name) => verify.split(/\n(?= {6}- )/).find((s) => s.includes(`- name: ${name}`));
  const url = step('Database for the tests');
  assert.match(url, /if: inputs\.postgres-image != ''\n/);
  assert.match(url, /TEST_DATABASE_URL=postgres:\/\/app:test@127\.0\.0\.1:5432\/service_test' >> "\$GITHUB_ENV"/);
  assert.ok(verify.indexOf(url) < verify.indexOf('- run: npm test'));
  const migration = step('The migration runs, and runs again');
  assert.match(migration, /if: inputs\.postgres-image != '' && inputs\.migration-check\n/);
  assert.equal(migration.match(/npm run migrate:ci/g).length, 2);
});

test('the migration step points DATABASE_URL at its own database and stops at the first failure', { skip: !has('bash') && 'bash not found' }, () => {
  const run = workflow.match(/- name: The migration runs, and runs again\n[\s\S]*?run: \|\n((?: {10}.*\n)+)/)[1].replace(/^ {10}/gm, '');
  const script = (failOn) => `node() { echo "node $1"; }; n=0; npm() { n=$((n + 1)); echo "npm $* $DATABASE_URL"; [ "$n" != "${failOn}" ]; }\n${run}`;
  const result = (failOn) => spawnSync('bash', ['-c', script(failOn)], { encoding: 'utf8', env: { ...process.env, TEST_DATABASE_URL: 'postgres://app:test@127.0.0.1:5432/service_test' } });
  const good = result(0);
  assert.equal(good.status, 0, good.stderr);
  assert.equal(good.stdout.match(/npm run migrate:ci postgres:\/\/app:test@127\.0\.0\.1:5432\/service_migrate/g).length, 2);
  assert.notEqual(result(3).status, 0, 'the second run of the migration fails');
});

test('ci.migration without ci.postgres is a registry error', () => {
  const copy = structuredClone(data);
  copy.projects.sharedServices[0].ci = { postgres: false, migration: true };
  assert.ok(checkAll({ data: copy, schemas: loadAll(root).schemas }).errors.some((e) => /ci\.migration needs ci\.postgres/.test(e)));
});
