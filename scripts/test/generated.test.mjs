import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { renderGeneratedFiles } from '../lib/generated.mjs';
import { loadAll } from '../lib/registry.mjs';
import { planTarget } from '../lib/sync-plan.mjs';

// Files generated from registry data for shared-ai and the Terraform repo (#705).
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { data } = loadAll(root);
const target = (repo) => data.sync.targets.find((t) => t.repo === `sirloinbh/${repo}`);
const planned = (repo, d = data) => planTarget({ root, data: d, target: target(repo), centralSha: 'abc1234' }).files;

test('shared-ai gets the active apps with their API ports as a TypeScript list', () => {
  const file = planned('shared-ai').find((f) => f.path === 'backend/src/apps.generated.ts');
  assert.ok(file, 'backend/src/apps.generated.ts is planned');
  assert.match(file.content, /^\/\/ Managed file\./);
  const lines = file.content.split('\n').filter((l) => /^  \['/.test(l));
  const active = data.projects.projects.filter((p) => p.status === 'active');
  assert.equal(lines.length, 12);
  assert.deepEqual(lines, active.map((p) => `  ['${p.name}', ${p.ports.api}],`));
});

test('the infra repo gets apps.json with the apps, the reserved subdomains, and the apps whose SSM keys the server reads', () => {
  const file = planned('shared-aws-infrastructure').find((f) => f.path === 'apps.json');
  const json = JSON.parse(file.content);
  assert.equal(json.apps.length, 12);
  assert.deepEqual(json.sharedServices, ['auth', 'ai', 'admin', 'billing']);
  assert.deepEqual(json.secretApps, [...json.apps, 'shared-auth', 'shared-ai', 'shared-security', 'shared-billing']);
});

test('shared-auth gets the app list with names, modes and the sensitive flag (#1816)', () => {
  const file = planned('shared-auth').find((f) => f.path === 'backend/src/apps.generated.ts');
  assert.match(file.content, /^\/\/ Managed file\./);
  assert.match(file.content, /^  'workout-memo': \{ name: 'FORM · My Workout Log', mode: 'owner-only', sensitive: true \},$/m);
  assert.match(file.content, /^  'wiki': \{ name: 'Study Notes Wiki', mode: 'owner-only' \},$/m);
  // A new owner-only app reaches shared-auth without a hand edit.
  const added = structuredClone(data);
  added.projects.projects.push({ ...added.projects.projects[0], name: 'new-app', displayName: 'New App', service: { subdomain: 'new-app' }, auth: { mode: 'owner-only' } });
  assert.match(planned('shared-auth', added).find((f) => f.path === 'backend/src/apps.generated.ts').content, /^  'new-app': \{ name: 'New App', mode: 'owner-only' \},$/m);
});

test('the apps get neither generated file', () => {
  for (const repo of ['workout-memo']) {
    const paths = planned(repo).map((f) => f.path);
    assert.ok(!paths.includes('apps.json') && !paths.includes('backend/src/apps.generated.ts'), repo);
  }
});

test('adding an active app to the registry changes both files, and a retired app drops out', () => {
  const copy = structuredClone(data);
  const first = copy.projects.projects[0];
  first.status = 'retired';
  const ts = planned('shared-ai', copy).find((f) => f.path === 'backend/src/apps.generated.ts').content;
  assert.ok(!ts.includes(`'${first.name}'`));
  const json = JSON.parse(planned('shared-aws-infrastructure', copy).find((f) => f.path === 'apps.json').content);
  assert.ok(!json.apps.includes(first.name));
});

test('the generated file may sit under a neverTouch pattern only through neverTouchExcept', () => {
  const copy = structuredClone(data);
  // Drop only the generated file's exception, so the list follows sync.config.json (#959 added backend/package.json).
  copy.sync.profiles.service.neverTouchExcept = copy.sync.profiles.service.neverTouchExcept.filter((p) => p !== 'backend/src/apps.generated.ts');
  assert.throws(() => planned('shared-ai', copy), /would write protected path backend\/src\/apps\.generated\.ts/);
});

test('an unknown generated kind is an error', () => {
  assert.throws(() => renderGeneratedFiles({ generatedFiles: { 'x.txt': 'nope' } }, data), /unknown kind "nope"/);
});

test('shared-ai gets the access mode of every app it can call (sirloinbh/shared-ai#107)', () => {
  const [file] = planned('shared-ai').filter((f) => f.path === 'backend/src/apps.generated.ts');
  const modes = file.content.split('APP_MODES')[1];
  const apps = data.projects.projects.filter((p) => p.status === 'active');
  for (const p of apps) assert.ok(modes.includes(`  '${p.name}': '${p.auth?.mode ?? 'open'}',`), p.name);
});
