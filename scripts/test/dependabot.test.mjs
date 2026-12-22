// templates/app/.github/dependabot.yml (#267, ADR-0037): version and security updates, a 14-day cooldown, grouped into one minor/patch PR and one major PR.
// An app has one lockfile, the root one (ADR-0022, #729).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { dependabotIgnores } from '../lib/vars.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const versions = JSON.parse(fs.readFileSync(path.join(root, 'versions.json'), 'utf8'));
const text = fs.readFileSync(path.join(root, 'templates/app/.github/dependabot.yml'), 'utf8');
// Top-level update entries, split on "  - package-ecosystem:".
const entries = text.split(/^ {2}- package-ecosystem: /m).slice(1);
const entry = (ecosystem) => entries.find((e) => e.startsWith(`${ecosystem}\n`));

test('one npm entry covers the root lockfile only', () => {
  assert.equal(entries.filter((e) => e.startsWith('npm\n')).length, 1);
  const npm = entry('npm');
  assert.match(npm, /^ {4}directory: \/$/m);
  assert.doesNotMatch(npm, /\/frontend|\/backend/, 'the sub-lockfiles are gone (#729)');
});

test('version updates are on for npm and GitHub Actions, with a 14-day cooldown and no docker entry (ADR-0037)', () => {
  assert.equal(entries.length, 2);
  for (const e of entries) {
    assert.match(e, /^ {4}open-pull-requests-limit: [1-9]\d*$/m);
    assert.match(e, /^ {6}default-days: 14$/m);
  }
  assert.ok(entry('github-actions'));
  assert.ok(!entry('docker'));
  assert.match(entry('npm'), /^ {6}exclude: \['@sirloinbh\/\*'\]$/m, 'own packages skip the cooldown (ADR-0004)');
});

test('central packages and actions are ignored so Dependabot and the sync do not fight', () => {
  assert.match(entry('npm'), /^ {4}ignore:\n\{\{dependabot\.ignoreNpm\}\}$/m);
  assert.match(entry('github-actions'), /^ {4}ignore:\n\{\{dependabot\.ignoreActions\}\}$/m);
  const names = (text) => [...text.matchAll(/dependency-name: '([^']+)'/g)].map((m) => m[1]);
  const { npm, actions } = dependabotIgnores(versions);
  assert.ok(names(npm).includes('@sirloinbh/auth-client') && names(npm).includes('eslint') && names(npm).includes('zod') && names(npm).includes('@tanstack/react-query'));
  assert.ok(names(actions).includes('actions/checkout') && names(actions).includes('sirloinbh/*'));
});

test('the service template covers the backend lockfile and ignores no npm package', () => {
  const service = fs.readFileSync(path.join(root, 'templates/service/.github/dependabot.yml'), 'utf8');
  assert.match(service, /^ {4}directory: \/backend$/m);
  assert.doesNotMatch(service, /ignoreNpm/);
});

test('security updates are grouped into minor/patch and major', () => {
  const groups = entry('npm').split(/^ {4}groups:\n/m)[1];
  const minor = groups.match(/^ {6}security-minor-patch:\n((?: {8}.*\n)+)/m)?.[1];
  const major = groups.match(/^ {6}security-major:\n((?: {8}.*\n?)+)/m)?.[1];
  assert.ok(minor && major, 'both groups exist');
  for (const g of [minor, major]) {
    assert.match(g, /^ {8}applies-to: security-updates$/m);
    assert.match(g, /^ {8}patterns: \['\*'\]$/m);
  }
  assert.match(minor, /^ {8}update-types: \[minor, patch\]$/m);
  assert.match(major, /^ {8}update-types: \[major\]$/m);
});
