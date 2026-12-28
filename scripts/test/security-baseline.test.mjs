import assert from 'node:assert/strict';
import test from 'node:test';
import { renderCompliance, repoStatus } from '../lib/compliance.mjs';
import { composeHardening, rlsStatus, securityBaseline, securityCells, securityFiles, signInBeforeRoutes } from '../lib/security-baseline.mjs';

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
  assert.deepEqual(securityCells(securityBaseline({ read, paths })), ['✓', '✓', '✗ none', '✗', '—']);

  const done = {
    ...files,
    'database/migrations/001_init.sql': 'CREATE TABLE entries (id serial, user_id text NOT NULL);\nALTER TABLE entries ENABLE ROW LEVEL SECURITY;',
    'backend/test/user-data.test.ts': "import { crossUserProblems } from '../src/standard/user-data.js';",
  };
  assert.deepEqual(securityCells(securityBaseline({ read: (p) => done[p] ?? null, paths: Object.keys(done) })), ['✓', '✓', '✓', '✓', '—']);

  const partial = { ...done, 'database/migrations/002_more.sql': 'CREATE TABLE notes (id serial, user_id text);' };
  assert.equal(securityCells(securityBaseline({ read: (p) => partial[p] ?? null, paths: Object.keys(partial) }))[2], '✗ 1/2 user tables');
});

test('without a file list RLS and the cross-user test stay unknown; no nginx file leaves CSP unknown', () => {
  const b = securityBaseline({ read: () => null, paths: null });
  assert.deepEqual(securityCells(b), ['—', '—', '—', '—', '—']);
  assert.deepEqual(securityCells(null), ['—', '—', '—', '—', '—']);
});

test('securityFiles lists the app file, the nginx file, the migrations and the cross-user tests', () => {
  assert.deepEqual(securityFiles(['README.md', 'database/migrations/001_a.sql', 'backend/test/cross-user.test.ts', 'backend/test/other.test.ts', 'database/seed.sql']), [
    'backend/src/app.ts',
    'frontend/nginx.conf',
    'compose.yaml',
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

const HARDENED = `services:
  db:
    image: postgres:17-alpine
    security_opt: ['no-new-privileges:true']
    cap_drop: [ALL]
    cap_add: [CHOWN]
  api:
    image: x-backend:\${IMAGE_TAG:-local}
    read_only: true
    tmpfs: [/tmp]
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
  web:
    image: x-frontend
    read_only: true
    cap_drop: [ALL]
    cap_add: [NET_BIND_SERVICE]
    security_opt: [no-new-privileges:true]
volumes:
  data:
`;

test('a compose file with every container hardened passes; Postgres may keep a writable root filesystem (#32)', () => {
  assert.deepEqual(composeHardening(HARDENED), { services: 3, gaps: [] });
  assert.equal(securityCells(securityBaseline({ read: (p) => (p === 'compose.yaml' ? HARDENED : null), paths: null }))[4], '✓');
});

test('each missing setting is listed per container (#32)', () => {
  const loose = `services:
  db:
    image: postgres:17-alpine
  api:
    image: x
    read_only: true
    cap_drop: [ALL]
  web:
    image: y
    security_opt: ['no-new-privileges:true']
`;
  assert.deepEqual(composeHardening(loose).gaps, ['db: no-new-privileges', 'db: cap_drop ALL', 'api: no-new-privileges', 'web: cap_drop ALL', 'web: read_only']);
  assert.match(securityCells(securityBaseline({ read: (p) => (p === 'compose.yaml' ? loose : null), paths: null }))[4], /^✗ 5 gaps: db: no-new-privileges, db: cap_drop ALL, api: no-new-privileges, …$/);
  assert.equal(composeHardening(null), null);
  assert.deepEqual(composeHardening('name: x\n'), { services: 0, gaps: [] });
  assert.ok(securityFiles(['a']).includes('compose.yaml'));
});

// The forms below are copied from the apps' migrations, app.ts files and tests (#1813).
const LOOP = `
CREATE TABLE goals (item text PRIMARY KEY);
CREATE TABLE audit_log (id bigserial PRIMARY KEY);
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'audit_log', 'goals'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS user_id text', tbl);
    EXECUTE format('UPDATE %I SET user_id = $1 WHERE user_id IS NULL', tbl) USING owner;
    EXECUTE format(
      'ALTER TABLE %I ALTER COLUMN user_id SET DEFAULT coalesce(nullif(current_setting(''app.user_id'', true), ''''), ''local'')',
      tbl);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
  END LOOP;
END
$$;
`;

test('tables protected in a migration loop are counted, and one left out of it is not (#1813)', () => {
  assert.deepEqual(rlsStatus([LOOP]), { userTables: ['goals', 'audit_log'], protectedTables: ['goals', 'audit_log'], rlsStatements: 2 });
  const missed = 'CREATE TABLE reminders (id int, user_id text NOT NULL);';
  const rls = rlsStatus([LOOP, missed]);
  assert.deepEqual(rls.userTables.filter((t) => !rls.protectedTables.includes(t)), ['reminders']);
  const paths = ['database/migrations/001.sql', 'database/migrations/002.sql'];
  const read = (p) => ({ [paths[0]]: LOOP, [paths[1]]: missed })[p] ?? null;
  assert.equal(securityCells(securityBaseline({ read, paths }))[2], '✗ 2/3 user tables');
});

test('the health check is not a route before the sign-in, and a router mounted with app.use is one (#1813)', () => {
  const guard = "  if (options.auth) app.use('/api', options.auth);\n";
  const health = "  app.get('/api/health', async (_req, res) => {});\n";
  const parser = "  app.use('/api/backup/restore', express.raw({ limit: '5mb' }));\n";
  assert.equal(signInBeforeRoutes(`${health}${parser}${guard}  app.use('/api/foods', foodsRouter(pool, today));\n`), true);
  assert.equal(signInBeforeRoutes(`  app.use('/api/foods', foodsRouter(pool));\n${guard}`), false);
  assert.equal(signInBeforeRoutes(`  app.use(\n    '/api/ledger/entries/csv',\n    entryCsvRouter(pool, { today }),\n  );\n${guard}`), false);
  assert.equal(signInBeforeRoutes(`  app.get('/api/healthz', h);\n${guard}`), false);
});

test("the apps' own two-user database test counts as a cross-user test (#1813)", () => {
  const file = 'backend/test/user-scope.integration.test.ts';
  const cell = (text) => securityCells(securityBaseline({ read: (p) => (p === file ? text : null), paths: [file] }))[3];
  assert.equal(cell("CREATE ROLE ${role} LOGIN PASSWORD 'pw' NOSUPERUSER NOBYPASSRLS; runAsUser('user-a'); runAsUser('user-b');"), '✓');
  assert.equal(cell("test('scope', () => { userScope('user-a'); userScope('user-b'); })"), '✗');
});

test('a table named as an exception does not count as a gap; an unnamed one still does (shared-security#105)', () => {
  const files = {
    'database/migrations/001.sql': 'CREATE TABLE a (user_id text); CREATE TABLE keys (user_id text); ALTER TABLE a ENABLE ROW LEVEL SECURITY;',
  };
  const cell = (exceptions) => securityCells(securityBaseline({ read: (p) => files[p] ?? null, paths: Object.keys(files), exceptions }))[2];
  assert.equal(cell(undefined), '✗ 1/2 user tables');
  assert.equal(cell([{ table: 'keys', reason: 'x' }]), '✓ (1 excepted)');
  assert.equal(cell([{ table: 'other', reason: 'x' }]), '✗ 1/2 user tables');
});
