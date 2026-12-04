import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { cell, envMismatches, parseEnvExample, renderCompliance, renderEnvMatrix, repoStatus } from '../lib/compliance.mjs';
import { buildManifest, MANIFEST_PATH } from '../lib/manifest.mjs';
import { loadAll } from '../lib/registry.mjs';
import { publishReports, remoteStatuses, renderReports, withoutStamp } from '../compliance.mjs';
import { fakeRepo } from './fake-github.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { data } = loadAll(root);
const study = data.projects.projects.find((p) => p.name === 'study-log');
const studyTarget = data.sync.targets.find((t) => t.project === 'study-log');
const meta = { generatedAt: '2026-10-22 00:00 UTC', centralSha: 'abcdef1234567' };

const annotated = [
  '# @desc PostgreSQL DB 이름 @required @used=compose',
  'POSTGRES_DB=study',
  '# @desc PostgreSQL 비밀번호 @required @secret @used=compose,backend',
  'POSTGRES_PASSWORD=hunter2',
  '# @desc API 포트 @required @used=backend',
  `PORT=${study.ports.api}`,
  '# --- project ---',
  '# @desc 기능 플래그 @used=frontend',
  'VITE_FEATURE=on',
].join('\n');
// The form the 8 apps have today: no tags at all.
const legacy = `POSTGRES_DB=study\nPOSTGRES_USER=study\nPOSTGRES_PASSWORD=change-this\nDATABASE_URL=postgres://study:change-this@localhost:55442/study\nPORT=3012\n`;

test('parses tags, sections, and keeps values', () => {
  const entries = parseEnvExample(annotated);
  assert.deepEqual(entries.map((e) => [e.key, e.desc, e.required, e.secret, e.used.join(','), e.section]), [
    ['POSTGRES_DB', 'PostgreSQL DB 이름', true, false, 'compose', 'central'],
    ['POSTGRES_PASSWORD', 'PostgreSQL 비밀번호', true, true, 'compose,backend', 'central'],
    ['PORT', 'API 포트', true, false, 'backend', 'central'],
    ['VITE_FEATURE', '기능 플래그', false, false, 'frontend', 'project'],
  ]);
});

test('untagged files treat passwords, tokens, and DATABASE_URL as secret', () => {
  const secret = Object.fromEntries(parseEnvExample(legacy).map((e) => [e.key, e.secret]));
  assert.deepEqual(secret, { POSTGRES_DB: false, POSTGRES_USER: false, POSTGRES_PASSWORD: true, DATABASE_URL: true, PORT: false });
});

test('cross-checks ports and DB names against the registry', () => {
  assert.deepEqual(envMismatches(parseEnvExample(legacy), study), [
    `PORT 3012 ≠ registry api ${study.ports.api}`,
    `DATABASE_URL port 55442 ≠ registry db ${study.ports.db}`,
  ]);
  assert.deepEqual(envMismatches(parseEnvExample(annotated), study), []);
});

test('repository status covers manifest files, packages, and the sync PR age', () => {
  const manifest = buildManifest({ centralSha: 'c0ffee1', profile: 'app', project: 'study-log', files: [{ path: '.editorconfig', mode: 'full', content: 'root = true\n' }], packages: { '@sirloinbh/tsconfig': '1.0.0' } });
  const repo = { [MANIFEST_PATH]: JSON.stringify(manifest), '.editorconfig': 'root = false\n', 'package.json': JSON.stringify({ devDependencies: { '@sirloinbh/tsconfig': '1.0.0' } }), '.env.example': legacy };
  const pulls = [{ number: 7, html_url: 'https://github.com/sirloinbh/study-log/pull/7', created_at: '2026-10-12T00:00:00Z', head: { ref: 'chore/standards-sync-c0ffee1' } }];
  const status = repoStatus({ target: studyTarget, project: study, read: (p) => repo[p] ?? null, pulls, now: new Date('2026-10-22T00:00:00Z') });
  assert.equal(status.synced, true);
  assert.deepEqual(status.problems, ['.editorconfig: changed']);
  assert.deepEqual(status.packages, [{ name: '@sirloinbh/tsconfig', expected: '1.0.0', actual: '1.0.0', ok: true }]);
  assert.deepEqual(status.syncPr, { number: 7, url: pulls[0].html_url, sha: null, checks: null, ageDays: 10 });
  assert.equal(status.envProblems.length, 2);
  const unsynced = repoStatus({ target: studyTarget, project: study, read: () => null });
  assert.equal(unsynced.synced, false);
});

test('packages are also found in workspace package.json files the manifest manages', () => {
  const field = (name) => ({ mode: 'fields', fields: { [`devDependencies.${name}`]: '1.0.0' } });
  const manifest = buildManifest({
    centralSha: 'c0ffee1', profile: 'app', project: 'study-log',
    files: [{ path: 'package.json', ...field('@sirloinbh/eslint-config') }, { path: 'frontend/package.json', ...field('@sirloinbh/tsconfig') }, { path: 'backend/package.json', ...field('@sirloinbh/tsconfig') }],
    packages: { '@sirloinbh/eslint-config': '1.0.0', '@sirloinbh/tsconfig': '1.0.0', '@sirloinbh/design-tokens': '1.0.0' },
  });
  const deps = (d) => JSON.stringify({ devDependencies: d });
  const repo = {
    [MANIFEST_PATH]: JSON.stringify(manifest),
    'package.json': deps({ '@sirloinbh/eslint-config': '1.0.0' }),
    'frontend/package.json': deps({ '@sirloinbh/tsconfig': '1.0.0' }),
    'backend/package.json': deps({ '@sirloinbh/tsconfig': '0.9.0' }),
  };
  const status = repoStatus({ target: studyTarget, project: study, read: (p) => repo[p] ?? null });
  assert.deepEqual(status.packages, [
    { name: '@sirloinbh/eslint-config', expected: '1.0.0', actual: '1.0.0', ok: true },
    // One workspace with the wrong version is reported even if another matches.
    { name: '@sirloinbh/tsconfig', expected: '1.0.0', actual: '0.9.0', ok: false },
    { name: '@sirloinbh/design-tokens', expected: '1.0.0', actual: null, ok: false },
  ]);
  repo['backend/package.json'] = deps({ '@sirloinbh/tsconfig': '1.0.0' });
  const fixed = repoStatus({ target: studyTarget, project: study, read: (p) => repo[p] ?? null });
  assert.equal(fixed.packages.find((p) => p.name === '@sirloinbh/tsconfig').ok, true);
});

test('reports never contain secret values', () => {
  const status = repoStatus({ target: studyTarget, project: study, read: (p) => (p === '.env.example' ? annotated + '\nDATABASE_URL=postgres://u:topsecret@localhost:1/x\n' : null) });
  const { 'docs/compliance.md': compliance, 'docs/env-matrix.md': matrix } = renderReports([status, { repo: 'sirloinbh/x', profile: 'app', unknown: 'no local clone' }], meta);
  for (const text of [compliance, matrix]) {
    assert.ok(!text.includes('hunter2'));
    assert.ok(!text.includes('topsecret'));
  }
  assert.match(matrix, /\| `POSTGRES_PASSWORD` \| PostgreSQL 비밀번호 \| yes \| yes \| \(secret\) \|/);
  assert.match(matrix, /\| `VITE_FEATURE` \| 기능 플래그 \|  \|  \| `on` \| frontend \|  \| project \|/);
  assert.match(compliance, /\| sirloinbh\/study-log \| not yet \|/);
  assert.match(compliance, /\| sirloinbh\/x \| unknown \(no local clone\) \|/);
});

test('remote statuses read every target through the API and mark unreachable ones', async () => {
  const repos = { 'sirloinbh/study-log': fakeRepo('sirloinbh/study-log', { '.env.example': legacy, 'package.json': '{}' }) };
  const getClient = async (repo) => {
    if (!repos[repo]) throw new Error('the sync App is not installed');
    return repos[repo].api;
  };
  const statuses = await remoteStatuses({ data, getClient, now: new Date('2026-10-22T00:00:00Z') });
  assert.equal(statuses.length, data.sync.targets.length);
  const s = statuses.find((x) => x.repo === 'sirloinbh/study-log');
  assert.equal(s.synced, false);
  assert.equal(s.env.length, 5);
  assert.equal(statuses.find((x) => x.repo === 'sirloinbh/workout-memo').unknown, 'the sync App is not installed');
});

test('the report PR opens once, then only updates when the content (not the time) changes', async () => {
  const central = fakeRepo('sirloinbh/project-standards', { 'README.md': '# x\n' });
  const status = repoStatus({ target: studyTarget, project: study, read: (p) => (p === '.env.example' ? legacy : null) });
  const first = await publishReports({ api: central.api, reports: renderReports([status], meta), centralSha: 'abcdef1234567' });
  assert.equal(first.status, 'opened');
  assert.deepEqual(first.changed, ['docs/compliance.md', 'docs/env-matrix.md', 'docs/metrics.md']);
  central.merge('chore/compliance-report');
  const later = renderReports([status], { ...meta, generatedAt: '2026-10-23 00:00 UTC' });
  assert.equal((await publishReports({ api: central.api, reports: later, centralSha: 'abcdef1234567' })).status, 'unchanged');
  assert.equal(withoutStamp(later['docs/compliance.md']), withoutStamp(renderReports([status], meta)['docs/compliance.md']));
});

test('table cells escape backslashes before pipes so a trailing backslash cannot break the table (#290)', () => {
  const bs = '\\'; // one backslash
  assert.equal(cell('a|b'), `a${bs}|b`);
  assert.equal(cell(`C:${bs}path${bs}`), `C:${bs}${bs}path${bs}${bs}`);
  // A value ending in a backslash, then the cell separator: the separator must stay a separator.
  const row = `| ${cell(`x${bs}`)} | y |`;
  assert.equal(row, `| x${bs}${bs} | y |`);
  assert.equal(cell(`p${bs}|q`), `p${bs}${bs}${bs}|q`, 'an escaped pipe in the value stays escaped');
  assert.equal(cell(42), '42');
});

test('Korean-text check counts markdown files and comment lines, and skips allowed or excluded content (#493)', async () => {
  const { koreanStats, DEFAULT_ALLOW, fileKind } = await import('../lib/korean-text.mjs');
  const { LEGACY_HEADER_TEXT } = await import('../lib/render.mjs');
  assert.ok(DEFAULT_ALLOW.includes(LEGACY_HEADER_TEXT));
  const files = [
    { path: 'README.md', text: '# 제목\nenglish\n한국어 문장\n' },
    { path: 'docs/ok.md', text: 'All English\n' },
    { path: 'src/a.ts', text: "const s = '한글 문자열';\n// 한글 주석\nconst x = 1; // 설명\n/* 블록\n * 별표 줄\n */\n" },
    { path: 'run.sh', text: '# 주석\necho hi\n' },
    { path: 'src/b.ts', text: `// ${LEGACY_HEADER_TEXT} main\n// chore: 중앙 표준 동기화 (project-standards@abc\n` },
    { path: 'AGENTS.md', text: 'Managed file (older files: "중앙 관리 파일") header.\n' },
    { path: 'node_modules/x/README.md', text: '한글\n' },
    { path: 'package-lock.json', text: '한글\n' },
    { path: 'test/__snapshots__/a.snap', text: '한글\n' },
    { path: 'logo.png', text: '한글\n' },
  ];
  const stats = koreanStats(files);
  assert.equal(stats.markdownFiles, 1);
  assert.equal(stats.commentLines, 5); // 한글 주석, 설명, 블록, 별표 줄 + shell comment
  assert.deepEqual(stats.files, ['README.md', 'src/a.ts', 'run.sh']);
  // The quoted legacy header name is allowed, but other Korean on the same line still counts (#512).
  assert.equal(koreanStats([{ path: 'a.md', text: '"중앙 관리 파일" 그리고 설명\n' }]).markdownFiles, 1);
  assert.equal(fileKind('node_modules/a.js'), null);
  assert.equal(fileKind('logo.png'), null);
});

test('the report shows Korean text as a warning, not a failure (#493)', async () => {
  const { koreanCell } = await import('../lib/compliance.mjs');
  assert.equal(koreanCell(null), '—');
  assert.equal(koreanCell({ markdownFiles: 0, commentLines: 0, files: [], partial: false }), '✓');
  assert.equal(koreanCell({ markdownFiles: 2, commentLines: 7, files: ['a.md'], partial: true }), '△ 2 md, 7 comments (partial scan)');
  const korean = { markdownFiles: 1, commentLines: 0, files: ['README.md'], partial: false };
  const status = { ...repoStatus({ target: studyTarget, project: study, read: () => null }), korean };
  const report = renderCompliance([status], meta);
  assert.match(report, /\| Korean text \|/);
  assert.match(report, /\| △ 1 md, 0 comments \|/);
  assert.match(report, /## Korean text[\s\S]*- `README\.md`/);
  assert.doesNotMatch(report, /✗ 1 md/);
});

test('the report shows which apps extend the strictest tsconfig preset, and never fails an app that does not (#1443)', async () => {
  const { strictestCell, strictestStatus } = await import('../lib/compliance.mjs');
  const extending = JSON.stringify({ extends: ['@sirloinbh/tsconfig/react-app.json', '@sirloinbh/tsconfig/strictest.json'] });
  const plain = JSON.stringify({ extends: '@sirloinbh/tsconfig/react-app.json' });
  assert.equal(strictestStatus(() => null), null);
  assert.deepEqual(strictestStatus((p) => ({ 'frontend/tsconfig.json': extending, 'backend/tsconfig.json': plain })[p] ?? null), { adopted: 1, total: 2 });
  assert.equal(strictestCell({ strictest: null }), '—');
  assert.equal(strictestCell({ strictest: { adopted: 0, total: 2 } }), '—');
  assert.equal(strictestCell({ strictest: { adopted: 1, total: 2 } }), '△ 1/2');
  assert.equal(strictestCell({ strictest: { adopted: 2, total: 2 } }), '✓');
  const status = repoStatus({ target: studyTarget, project: study, read: (p) => ({ 'frontend/tsconfig.json': extending })[p] ?? null });
  const report = renderCompliance([status], meta);
  assert.match(report, /\| Strict tsconfig \|/);
  const rows = report.split('\n').filter((l) => l.startsWith('|')).map((l) => l.split(' | '));
  const column = rows[0].findIndex((h) => h.includes('Strict tsconfig'));
  assert.ok(column > 0);
  assert.equal(rows[2][column], '✓', 'the repo row shows the adoption');
});

test('@ssm= tags are parsed, checked against the app, and shown in the env matrix without values (ADR-0014)', () => {
  const text = `${annotated}\n# @desc Holidays @secret @used=backend @ssm=/sirloinbh/shared/data-go-kr-service-key\nHOLIDAY_API_KEY=\n# @desc Wrong app @secret @ssm=/sirloinbh/money-ledger/tiingo-api-key\nTIINGO_API_KEY=\n`;
  const entries = parseEnvExample(text);
  assert.equal(entries.find((e) => e.key === 'HOLIDAY_API_KEY').ssm, '/sirloinbh/shared/data-go-kr-service-key');
  assert.equal(entries.find((e) => e.key === 'PORT').ssm, null);
  assert.deepEqual(envMismatches(entries, study), ['TIINGO_API_KEY: /sirloinbh/money-ledger/tiingo-api-key belongs to money-ledger; this app may read only /sirloinbh/shared/ and /sirloinbh/study-log/']);
  const md = renderEnvMatrix([{ repo: 'sirloinbh/study-log', profile: 'app', env: entries, envProblems: [] }], meta);
  assert.match(md, /\| `HOLIDAY_API_KEY` \| Holidays \|  \| yes \| \(secret\) \| backend \| `\/sirloinbh\/shared\/data-go-kr-service-key` \| project \|/);
});
