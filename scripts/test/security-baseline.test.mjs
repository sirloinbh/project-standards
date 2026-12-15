import assert from 'node:assert/strict';
import test from 'node:test';
import { renderCompliance, repoStatus } from '../lib/compliance.mjs';
import { rlsStatus, securityBaseline, securityCells, securityFiles, signInBeforeRoutes } from '../lib/security-baseline.mjs';

const GUARDED = "app.use('/api', refuseCrossSiteWrites);\n  if (options.auth) {\n    app.use('/api', options.auth);\n  }\n  app.get('/api/me', me);\n  app.get('/api/health', health);\n";
const UNGUARDED = "app.get('/api/me', me);\napp.use('/api', options.auth);\n";

test('the sign-in guard must be mounted on /api before the first /api route', () => {
  assert.equal(signInBeforeRoutes(GUARDED), true);
  assert.equal(signInBeforeRoutes(UNGUARDED), false);
  assert.equal(signInBeforeRoutes("app.get('/api/me', me);"), false);
  assert.equal(signInBeforeRoutes("app.use('/api', auth);\napp.get('/api/me', me);"), true);
  assert.equal(signInBeforeRoutes(null), null, 'an unreadable file is unknown, not a failure');
});

test('RLS covers every table with a user_id: create table, add column, enable, and drop are followed in order', () => {
  const sql = [
    'CREATE TABLE entries (id serial primary key, user_id text NOT NULL, name text); -- user data',
    'CREATE TABLE IF NOT EXISTS public.rates (day date primary key, value numeric);',
    'ALTER TABLE workouts ADD COLUMN IF NOT EXISTS user_id text;',
    "CREATE TABLE workouts (id serial primary key);",
    'ALTER TABLE entries ENABLE ROW LEVEL SECURITY;',
    'CREATE TABLE old_notes (id serial, user_id text);',
    'DROP TABLE old_notes;',
  ];
  const status = rlsStatus(sql);
  assert.deepEqual(status.userTables.sort(), ['entries', 'workouts']);
  assert.deepEqual(status.protectedTables, ['entries']);
  assert.equal(status.rlsStatements, 1);
  const full = rlsStatus([...sql, 'ALTER TABLE workouts ENABLE ROW LEVEL SECURITY;']);
  assert.deepEqual(full.protectedTables.sort(), ['entries', 'workouts']);
});

test('a commented-out statement does not count', () => {
  const status = rlsStatus(['CREATE TABLE a (user_id text);\n-- ALTER TABLE a ENABLE ROW LEVEL SECURITY;\n/* ALTER TABLE a ENABLE ROW LEVEL SECURITY; */']);
  assert.equal(status.rlsStatements, 0);
});

test('an app without RLS shows a failing row; the full baseline shows four ticks', () => {
  const files = {
    'backend/src/app.ts': GUARDED,
    'frontend/nginx.conf': 'add_header Content-Security-Policy $csp always;',
    'database/migrations/001_init.sql': 'CREATE TABLE entries (id serial, name text);',
  };
  const paths = Object.keys(files);
  const read = (p) => files[p] ?? null;
  assert.deepEqual(securityCells(securityBaseline({ read, paths })), ['✓', '✓', '✗ none', '✗']);

  const done = {
    ...files,
    'database/migrations/001_init.sql': 'CREATE TABLE entries (id serial, user_id text NOT NULL);\nALTER TABLE entries ENABLE ROW LEVEL SECURITY;',
    'backend/test/user-data.test.ts': "import { crossUserProblems } from '../src/standard/user-data.js';",
  };
  assert.deepEqual(securityCells(securityBaseline({ read: (p) => done[p] ?? null, paths: Object.keys(done) })), ['✓', '✓', '✓', '✓']);

  const partial = { ...done, 'database/migrations/002_more.sql': 'CREATE TABLE notes (id serial, user_id text);' };
  assert.equal(securityCells(securityBaseline({ read: (p) => partial[p] ?? null, paths: Object.keys(partial) }))[2], '✗ 1/2 user tables');
});

test('without a file list RLS and the cross-user test stay unknown; no nginx file leaves CSP unknown', () => {
  const b = securityBaseline({ read: () => null, paths: null });
  assert.deepEqual(securityCells(b), ['—', '—', '—', '—']);
  assert.deepEqual(securityCells(null), ['—', '—', '—', '—']);
});

test('securityFiles lists the app file, the nginx file, the migrations and the cross-user tests', () => {
  assert.deepEqual(securityFiles(['README.md', 'database/migrations/001_a.sql', 'backend/test/cross-user.test.ts', 'backend/test/other.test.ts', 'database/seed.sql']), [
    'backend/src/app.ts',
    'frontend/nginx.conf',
    'database/migrations/001_a.sql',
    'backend/test/cross-user.test.ts',
  ]);
});

test('the report has a Security baseline table with one row per app and nothing for a service', () => {
  const app = { repo: 'sirloinbh/study-log', profile: 'app' };
  const files = { 'backend/src/app.ts': GUARDED };
  const status = repoStatus({ target: app, project: undefined, read: (p) => files[p] ?? null, paths: Object.keys(files) });
  assert.equal(status.security.signIn, true);
  const service = repoStatus({ target: { repo: 'sirloinbh/shared-ai', profile: 'service' }, project: undefined, read: () => null });
  assert.equal(service.security, null);
  const report = renderCompliance([status, service, { repo: 'sirloinbh/other', profile: 'app', unknown: 'no clone' }], { generatedAt: 't', centralSha: 'abcdef1234567' });
  assert.match(report, /## Security baseline/);
  assert.match(report, /\| sirloinbh\/study-log \| ✓ \| — \| ✗ none \| ✗ \|/);
  assert.match(report, /\| sirloinbh\/other \| unknown \| — \| — \| — \|/);
  assert.ok(!report.split('## Security baseline')[1].includes('shared-ai'), 'a service has no row');
});
