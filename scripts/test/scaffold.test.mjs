import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkAll, loadAll } from '../lib/registry.mjs';
import { CONTRACT_COPIES, packageVars, renderScaffold, RUNBOOKS, writeScaffold } from '../scaffold.mjs';
import { checkComposeWarnings, checkMemoryLimits, pageLanguageProblem, runCheck } from '../standards-check.mjs';

const root = path.join(import.meta.dirname, '..', '..');
const sha = 'a'.repeat(40);

// A virtual project in slot 99, built by the slot formula (docs/design.md 6.1).
function withSlot99() {
  const loaded = loadAll(root);
  const data = structuredClone(loaded.data);
  data.projects.projects.push({
    slot: 99,
    status: 'active',
    name: 'sample-app',
    icon: 'Box',
    title: 'Sample',
    displayName: 'Sample · Scaffold check',
    domain: 'Sample',
    summary: 'A made-up project for checking the scaffold render.',
    tagline: 'A sample app for checking the scaffold.',
    public: false,
    repos: { umbrella: 'sample-app' },
    ports: { web: 8199, api: 3199, e2eApi: 3299, vite: 5299, e2eWeb: 5399, db: 15499 },
    db: { name: 'sample', testName: 'sample_test' },
    service: { domain: null, subdomain: 'sample-app' },
    aws: { prefix: null },
    features: { e2e: true, e2eVisual: false, openapi: false, contract: true, ui: true, vitest: true, claude: false, devcontainer: false, lighthouse: false, msw: false, query: false, knipStrict: false, darkOnly: false, jobs: false, aiShell: false, webPush: false },
    skills: [],
    allowedDifferences: [],
  });
  data.sync.targets.push({ repo: 'sirloinbh/sample-app', profile: 'app', project: 'sample-app' });
  return { data, schemas: loaded.schemas };
}

const slot99 = withSlot99();
const files = renderScaffold({ data: slot99.data, project: 'sample-app', centralSha: sha });
const byPath = new Map(files.map((f) => [f.path, f.content]));

test('the slot 99 project is a valid registry entry', () => {
  assert.deepEqual(checkAll(slot99).errors, []);
});

test('renders without leftover template variables (GitHub ${{ }} expressions stay)', () => {
  // .standards/ holds vendored central scripts, copied without rendering; their source mentions {{ }}. The delivered UI kit is plain TSX (JSX style={{ }}).
  for (const { path: file, content } of files.filter((f) => typeof f.content === 'string' && !f.path.startsWith('.standards/') && !f.path.startsWith('frontend/src/components/'))) assert.doesNotMatch(content, /(?<!\$)\{\{/, file);
  assert.ok(!files.some((f) => f.path.endsWith('.tmpl')));
});

test('a new app declares the language of its English screens (#1804)', () => {
  const page = files.find((f) => f.path === 'frontend/index.html').content;
  assert.equal(pageLanguageProblem(page, false), null);
  assert.match(page, /<html lang="en">/);
});

test('includes the standard tree, operations docs, managed files and the manifest', () => {
  for (const file of [
    'AGENTS.project.md', 'README.md', 'compose.yaml', '.env.example', 'playwright.config.ts', 'shared/contract.ts',
    'frontend/src/app.tsx', 'frontend/src/lib/utils.ts', 'backend/src/routes/health.ts', 'backend/src/migrate.ts', 'backend/src/standard/migrate.ts', 'backend/src/standard/migrations.ts', 'backend/src/standard/db.ts',
    'database/migrations/001_init.sql', 'e2e/overview.spec.ts', ...Object.values(RUNBOOKS), ...CONTRACT_COPIES,
    'AGENTS.md', '.npmrc', '.gitignore', '.github/workflows/ci.yml', 'frontend/Dockerfile', '.standards/check.mjs', '.standards/manifest.json',
  ]) assert.ok(byPath.has(file), file);
  for (const copy of CONTRACT_COPIES) assert.equal(byPath.get(copy), byPath.get('shared/contract.ts'));
  assert.match(byPath.get('.npmrc'), /^ignore-scripts=true$/m);
});

test('the first commit passes knip and the e2e check: scripts run their tests, no unused dependency or export (#1271)', () => {
  const pkg = JSON.parse(byPath.get('package.json'));
  // knip counts scripts/test/*.test.mjs as used only when a script runs them, like in the other apps.
  assert.match(pkg.scripts['test:skills'], /scripts\/test\/claude-skills\.test\.mjs/);
  assert.match(pkg.scripts['contract:check'], /scripts\/test\/contract\.test\.mjs/);
  assert.match(pkg.scripts.check, /npm run test:skills/);
  assert.match(pkg.scripts.dev, /^concurrently /);
  // The workspaces extend @sirloinbh/tsconfig, so a root copy is an unused devDependency.
  assert.equal(pkg.devDependencies['@sirloinbh/tsconfig'], undefined);
  for (const ws of ['backend', 'frontend']) assert.ok(JSON.parse(byPath.get(`${ws}/package.json`)).devDependencies['@sirloinbh/tsconfig'], ws);
  // Every helper routes/shared.ts re-exports is imported by another backend file.
  const reexported = byPath.get('backend/src/routes/shared.ts').match(/export \{([^}]+)\} from/)[1].split(',').map((name) => name.trim());
  const importers = files.filter((f) => f.path.startsWith('backend/src/') && f.path !== 'backend/src/routes/shared.ts' && /from '\.{1,2}\/(routes\/)?shared\.js'/.test(f.content));
  for (const name of reexported) assert.ok(importers.some((f) => new RegExp(`\\b${name}\\b`).test(f.content)), name);
  // The e2e check reads the status line app.tsx renders.
  assert.match(byPath.get('frontend/src/app.test.tsx'), /findByText\('Server connected'\)/);
  assert.match(byPath.get('e2e/overview.spec.ts'), /toHaveText\('Server connected'\)/);
});

test('the db health check asks over TCP, so the first-run temporary server is not taken as ready (#392)', () => {
  assert.match(byPath.get('compose.yaml'), /test: \['CMD-SHELL', 'pg_isready -h 127\.0\.0\.1 /);
});

test('the backend follows the API rules: app.ts, routes/, contract copy, OpenAPI document', () => {
  for (const file of ['backend/src/app.ts', 'backend/src/routes/shared.ts', 'backend/src/contract.ts', 'backend/src/openapi.ts', 'backend/src/openapi-cli.ts', 'backend/src/standard/openapi.ts', 'backend/src/standard/openapi-cli.ts', 'backend/test/openapi.test.ts', 'docs/openapi.json']) assert.ok(byPath.has(file), file);
  const app = byPath.get('backend/src/app.ts');
  assert.match(app, /app\.use\('\/api', notFound\);\n\s+app\.use\(createErrorHandler\(\{ fields: true \}\)\);/);
  assert.match(byPath.get('shared/contract.ts'), /export type ApiError = \{ error: string \};/);

  // docs/openapi.json is what openapi.ts builds: one path per operation, the shared Error schema.
  const spec = JSON.parse(byPath.get('docs/openapi.json'));
  assert.equal(spec.info.title, 'Sample API');
  assert.match(byPath.get('backend/src/openapi.ts'), /title: 'Sample API'/);
  const operations = [...byPath.get('backend/src/openapi.ts').matchAll(/^ {2}'(GET|POST|PUT|PATCH|DELETE) (\/api\/[^']*)': \{\s*summary: '([^']+)'/gm)];
  assert.deepEqual(operations.map((m) => `${m[1]} ${m[2]}`), ['GET /api/health', 'GET /api/me']);
  assert.deepEqual(Object.keys(spec.paths), ['/api/health', '/api/me']);
  assert.equal(spec.paths['/api/health'].get.summary, operations[0][3]);
  assert.equal(spec.paths['/api/me'].get.summary, operations[1][3]);
  assert.deepEqual(spec.components.schemas.Error.required, ['error']);
  assert.equal(byPath.get('docs/openapi.json'), `${JSON.stringify(spec, null, 2)}\n`, 'written the way openapi-cli.ts writes it');

  // The generated JSON is not reformatted by prettier: it stays in the project section of .prettierignore.
  const ignore = byPath.get('.prettierignore');
  assert.ok(ignore.indexOf('docs/openapi.json') > ignore.indexOf('# --- project ---'));
  assert.equal(JSON.parse(byPath.get('backend/package.json')).scripts.openapi, 'tsx src/openapi-cli.ts');
  assert.equal(JSON.parse(byPath.get('package.json')).scripts.openapi, 'npm run openapi -w backend');
});

test('a new app starts behind the shared sign-in (#550): middleware, gate, compose network, env key', () => {
  // The managed files the scaffold imports arrive with the sync (templates/), so they are in the rendered tree.
  for (const file of ['backend/src/standard/auth.ts', 'frontend/src/sign-in.tsx', 'frontend/src/auth-origin.ts', 'backend/test/sign-in.test.ts']) assert.ok(byPath.has(file), file);
  assert.match(byPath.get('backend/src/app.ts'), /if \(options\.auth\) app\.use\('\/api', options\.auth\);\n\s+app\.get\('\/api\/me', meHandler\);/);
  // #667: without the sign-in (explicit local mode only) the API listens on 127.0.0.1.
  assert.match(byPath.get('backend/src/server.ts'), /const auth = sharedAuth\(\);\nconst host = listenHost\(auth !== undefined\);\nconst server = createApp\(pool, \{ auth \}\)\.listen\(port, host,/);
  assert.match(byPath.get('frontend/src/app.tsx'), /<SignInGate>[\s\S]*<AppShell [^>]*actions=\{<AccountActions \/>\}/);
  const compose = byPath.get('compose.yaml');
  assert.match(compose, /AUTH_INTERNAL_URL: \$\{AUTH_INTERNAL_URL:-http:\/\/shared-auth-api:3110\}\n/);
  assert.match(compose, /^ {6}shared-auth: \{\}$/m);
  assert.match(compose, /^networks:\n {2}shared-auth:\n {4}external: true$/m);
  assert.match(byPath.get('.env.example'), /^AUTH_INTERNAL_URL=$/m);
});

test('a new app serves its AI tools to shared-ai on the shared-ai network (ADR-0017, #611)', () => {
  const compose = byPath.get('compose.yaml');
  assert.match(compose, /AI_TOOLS_PUBLIC_KEY: \$\{AI_TOOLS_PUBLIC_KEY:-\}/);
  assert.match(compose, /^ {6}shared-ai: \{ aliases: \[[a-z-]+-api\] \}$/m);
  assert.match(compose, /^ {2}shared-ai:\n {4}name: shared-ai\n {4}external: true$/m);
  assert.match(byPath.get('.env.example'), /@ssm=\/sirloinbh\/shared\/ai-tools-public-key\nAI_TOOLS_PUBLIC_KEY=$/m);
});

test('the migration runner keeps the history table and lock key documented in docs/conventions/database.md', () => {
  const runner = byPath.get('backend/src/standard/migrations.ts') + byPath.get('backend/src/standard/migrate.ts');
  const doc = fs.readFileSync(path.join(root, 'docs/conventions/database.md'), 'utf8');
  for (const token of ['schema_migrations', 'name text PRIMARY KEY', 'checksum text NOT NULL', 'applied_at timestamptz NOT NULL', '581_000', '^(\\d{3})_[a-z0-9_]+\\.sql$']) {
    assert.ok(runner.includes(token), `runner: ${token}`);
    assert.ok(doc.includes(token), `doc: ${token}`);
  }
  assert.match(byPath.get('backend/package.json'), /"db:migrate": "tsx --env-file-if-exists=\.\.\/\.env src\/migrate\.ts"/);
  assert.match(byPath.get('package.json'), /"db:migrate": "npm run db:migrate -w backend --"/);
});

test('the rendered repository passes standards-check with no problems or warnings', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scaffold-'));
  try {
    writeScaffold(files, dir);
    // A real repository gets the shared packages from npm ci; stand in for that install here.
    for (const [name, version] of Object.entries(loadAll(root).data.versions.packages)) {
      if (!version) continue;
      fs.mkdirSync(path.join(dir, 'node_modules', name), { recursive: true });
      fs.writeFileSync(path.join(dir, 'node_modules', name, 'package.json'), JSON.stringify({ name, version }));
    }
    const { problems, warnings } = runCheck(dir);
    assert.deepEqual(problems, []);
    assert.deepEqual(warnings, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('dependencies are exact and match versions.json (shared app dependencies) and own packages', () => {
  const shared = loadAll(root).data.versions.dependencies;
  const ownVersions = loadAll(root).data.versions.packages;
  const policy = new Map(Object.values(shared).flatMap((sections) => Object.values(sections).flatMap((deps) => Object.entries(deps))));
  const own = { ...packageVars(root), designTokens: ownVersions['@sirloinbh/design-tokens'] };
  const checked = [];
  for (const file of ['package.json', 'frontend/package.json', 'backend/package.json']) {
    const pkg = JSON.parse(byPath.get(file));
    for (const [name, version] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
      assert.match(version, /^\d+\.\d+\.\d+$/, `${file} ${name}`);
      if (policy.has(name)) {
        assert.equal(version, policy.get(name), `${file} ${name}`);
        checked.push(name);
      }
      // A package is at its released version (versions.json) until the tag for a new local version is pushed (two-PR release).
      if (name.startsWith('@sirloinbh/')) assert.ok([...Object.values(own), ...Object.values(ownVersions)].includes(version), `${file} ${name}`);
    }
    assert.equal(pkg.packageManager, `npm@${slot99.data.versions.npm}`);
  }
  assert.ok(checked.includes('react') && checked.includes('express') && checked.includes('vite'));
});

test('every registered project renders', () => {
  const { data } = loadAll(root);
  for (const target of data.sync.targets.filter((t) => t.profile === 'app')) {
    assert.ok(renderScaffold({ data, project: target.project, centralSha: sha }).length > 40, target.project);
  }
});

test('refuses to write into a folder that is not empty', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scaffold-'));
  try {
    fs.writeFileSync(path.join(dir, 'keep.txt'), 'x');
    assert.throws(() => writeScaffold(files, dir), /is not empty/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the CLI explains its usage', () => {
  assert.throws(() => execFileSync(process.execPath, [path.join(root, 'scripts/scaffold.mjs')], { stdio: 'pipe' }), (e) => e.status === 2 && /Usage/.test(e.stderr));
});

test('the scaffold health test expects the error texts the managed standard/http.ts sends (#608)', () => {
  const http = fs.readFileSync(path.join(root, 'templates/app/backend/src/standard/http.ts'), 'utf8');
  const test = fs.readFileSync(path.join(root, 'scaffold/app/backend/test/health.test.ts'), 'utf8');
  const expected = [...test.matchAll(/error: '([^']+)'/g)].map((m) => m[1]);
  assert.ok(expected.length >= 3, 'the health test checks the three shared error texts');
  for (const text of expected) assert.ok(http.includes(`'${text}'`), `standard/http.ts does not send "${text}"`);
});

// The shared contract is opt-in (ADR-0026, #782): the scaffold writes it only when features.contract is on.
function renderWithContract(on) {
  const data = structuredClone(slot99.data);
  data.projects.projects.find((p) => p.name === 'sample-app').features.contract = on;
  return renderScaffold({ data, project: 'sample-app', centralSha: sha });
}

test('without features.contract the scaffold has no contract file or copies, and still passes standards-check', () => {
  const off = renderWithContract(false);
  const paths = new Set(off.map((f) => f.path));
  for (const file of ['shared/contract.ts', ...CONTRACT_COPIES]) assert.ok(!paths.has(file), file);
  assert.ok(paths.has('scripts/contract.mjs'), 'the check script is still managed and passes when there is no contract');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scaffold-off-'));
  try {
    writeScaffold(off, dir);
    for (const [name, version] of Object.entries(loadAll(root).data.versions.packages)) {
      if (!version) continue;
      fs.mkdirSync(path.join(dir, 'node_modules', name), { recursive: true });
      fs.writeFileSync(path.join(dir, 'node_modules', name, 'package.json'), JSON.stringify({ name, version }));
    }
    const { problems } = runCheck(dir);
    assert.deepEqual(problems, []);
    const run = execFileSync(process.execPath, [path.join(dir, 'scripts/contract.mjs')], { encoding: 'utf8' });
    assert.match(run, /does not use the shared contract/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('with features.contract the scaffold writes the contract and both copies', () => {
  const on = new Map(renderWithContract(true).map((f) => [f.path, f.content]));
  for (const copy of CONTRACT_COPIES) assert.equal(on.get(copy), on.get('shared/contract.ts'));
});

test('idSchema takes digits only, up to 15 like parseId, and no longer coerces "1e3", "0x10" or true (ADR-0025)', () => {
  const text = byPath.get('shared/contract.ts');
  assert.doesNotMatch(text, /z\.coerce/);
  const pattern = String.raw`/^[1-9]\d{0,14}$/`;
  assert.ok(text.includes(pattern), 'same pattern as ID_PATTERN in standard/http.ts');
  const http = fs.readFileSync(path.join(root, 'templates/app/backend/src/standard/http.ts'), 'utf8');
  assert.ok(http.includes(`export const ID_PATTERN = ${pattern};`));
});

test('the scaffold gives api a healthcheck on /api/health and web waits for it (#875)', () => {
  const compose = byPath.get('compose.yaml');
  const api = compose.match(/^ {2}api:\n([\s\S]*?)^ {2}web:/m)[1];
  assert.match(api, /^ {4}healthcheck:\n {6}test:\n {8}\[\n {10}'CMD',\n {10}'node',\n {10}'-e',\n {10}"fetch\('http:\/\/127\.0\.0\.1:\d+\/api\/health'\)/m);
  assert.match(compose, /^ {4}depends_on:\n {6}api: \{ condition: service_healthy \}\n/m);
  assert.deepEqual(checkComposeWarnings(compose), []);
});

test('the scaffold limits the memory of every container (#1830)', () => {
  const compose = byPath.get('compose.yaml');
  assert.deepEqual(checkMemoryLimits(compose), []);
  assert.deepEqual([...compose.matchAll(/^ {4}(mem_limit|memswap_limit): (\w+)$/gm)].map((m) => m[2]), ['256m', '512m', '512m', '1g', '64m', '128m']);
});

// #1389, #1281: a fresh `npm install` hoists the newest playwright-core for @axe-core/playwright, so the scaffold pins it to @playwright/test.
test('the scaffold pins playwright-core to the @playwright/test version (#1389, #1281)', () => {
  const pkg = JSON.parse(byPath.get('package.json'));
  const playwright = pkg.devDependencies['@playwright/test'];
  assert.match(playwright, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.overrides?.['playwright-core'], playwright);
  assert.equal(playwright, slot99.data.versions.dependencies.root.devDependencies['@playwright/test']);
});


// #1348: the README is a product page; the procedure, commands and ports moved to the managed CONTRIBUTING.md.
test('the scaffold README follows the product outline and links CONTRIBUTING.md, which holds the baseline (#1348)', () => {
  const headings = [...byPath.get('README.md').matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(headings, ['What and why', 'Screenshots', 'Demo', 'Features', 'Architecture', 'Technical highlights', 'Run']);
  assert.match(byPath.get('README.md'), /\]\(CONTRIBUTING\.md\)/);
  assert.doesNotMatch(byPath.get('README.md'), /Development baseline|npm run check/);
  const contributing = byPath.get('CONTRIBUTING.md');
  assert.ok(contributing, 'CONTRIBUTING.md is rendered');
  assert.match(contributing, /^## Development baseline$/m);
  assert.match(contributing, /Node\.js \*\*24\.\d+\.\d+\*\*/);
  assert.match(contributing, /\| Web \(Docker\) \| 8199 \|/);
  assert.match(contributing, /\[AGENTS\.md\]\(AGENTS\.md\)/);
});

// #1432: the managed CONTRIBUTING.md lands in apps that never got the scaffold's deployment docs, so it may link only
// to files every app has: a relative link must point to a scaffolded file, anything else is a full URL.
test('every relative link in the managed CONTRIBUTING.md points to a file the scaffold produces (#1432)', () => {
  const contributing = byPath.get('CONTRIBUTING.md');
  const targets = [...contributing.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((m) => m[1])
    .filter((target) => !/^[a-z]+:/i.test(target) && !target.startsWith('#'))
    .map((target) => target.split('#')[0]);
  assert.ok(targets.length > 0, 'the file has relative links to check');
  for (const target of targets) assert.ok(byPath.has(target), `CONTRIBUTING.md links to ${target}, which the scaffold does not produce`);
  assert.doesNotMatch(contributing, /\]\(docs\/(deployment|backup-restore)\.md\)/);
});
