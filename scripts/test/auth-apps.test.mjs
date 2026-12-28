import assert from 'node:assert/strict';
import test from 'node:test';
import { authAppsProblems, authListed, parseApps } from '../lib/auth-apps.mjs';
import { repoStatus, renderCompliance } from '../lib/compliance.mjs';

const COPY = `const APPS: Record<string, { name: string; mode: AppMode; sensitive?: true }> = {
  'workout-memo': { name: 'FORM · My Workout Log', mode: 'owner-only', sensitive: true },
  'study-log': { name: 'Study Log', mode: 'open' },
};`;
const projects = [
  { name: 'workout-memo', displayName: 'FORM · My Workout Log', auth: { mode: 'owner-only' }, service: { subdomain: 'workout-memo' } },
  { name: 'study-log', displayName: 'Study Log', service: { subdomain: 'study-log' } },
  { name: 'infra', displayName: 'Infra', service: { subdomain: null } },
];

test('a matching copy has no problems', () => {
  assert.equal(parseApps(COPY).size, 2);
  assert.deepEqual(authAppsProblems(COPY, projects), []);
});

test('a drifting copy lists a missing app, a different name, a different mode and an extra app', () => {
  const drift = COPY.replace("mode: 'owner-only'", "mode: 'open'").replace('Study Log', 'Study').concat("\n  'gone': { name: 'Gone', mode: 'open' },");
  const problems = authAppsProblems(drift, [...projects, { name: 'new', displayName: 'New', auth: { mode: 'owner-only' }, service: { subdomain: 'new' } }]);
  assert.deepEqual(problems, ['workout-memo mode open ≠ registry owner-only', 'study-log name "Study" ≠ registry "Study Log"', 'new is missing (registry mode owner-only)', 'gone is not in the registry']);
});

test('a site must be in the copy too, with its mode (develop-skill#103)', () => {
  const listed = authListed({ projects: { projects, sites: [{ name: 'notes', displayName: 'Notes', subdomain: 'wiki', auth: { mode: 'owner-only' } }] } });
  assert.deepEqual(authAppsProblems(COPY, listed), ['wiki is missing (registry mode owner-only)']);
  assert.deepEqual(authAppsProblems(`${COPY}\n  'wiki': { name: 'Notes', mode: 'owner-only' },`, listed), []);
});

test('an unreadable copy is unknown, not a failure', () => {
  assert.equal(authAppsProblems(null, projects), null);
  assert.equal(authAppsProblems('export const x = 1;', projects), null);
});

test('only the shared-auth status carries the check and the report lists it', () => {
  const read = (p) => (p === 'backend/src/apps.ts' ? COPY.replace('Study Log', 'Study') : null);
  const status = repoStatus({ target: { repo: 'sirloinbh/shared-auth', profile: 'service' }, project: null, read, projects });
  assert.equal(status.authApps.length, 1);
  assert.equal(repoStatus({ target: { repo: 'sirloinbh/study-log', profile: 'app' }, project: null, read, projects }).authApps, null);
  const text = renderCompliance([status], { generatedAt: 'x', centralSha: 'abcdef1234' });
  assert.match(text, /## Shared-auth app list/);
  assert.match(text, /✗ sirloinbh\/shared-auth: study-log name/);
});

test('a shared-auth that imports the generated list cannot drift (#1816)', () => {
  assert.deepEqual(authAppsProblems("import { APPS } from './apps.generated.js';\n", [{ name: 'a', service: { subdomain: 'a' } }]), []);
});

test('an apps.ts that cannot be read shows as unknown in the report (#1816)', () => {
  const status = (text) => repoStatus({ target: { repo: 'sirloinbh/shared-auth', profile: 'service' }, project: null, read: (p) => (p === 'backend/src/apps.ts' ? text : null), pulls: [], now: new Date(), projects: [] });
  assert.deepEqual(status('const APPS = makeApps();').authApps, ['unknown: apps.ts could not be read']);
});
