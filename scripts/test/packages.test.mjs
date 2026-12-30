import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkAll, checkPackage, checkTag } from '../package-guard.mjs';
import { createConfig } from '../../packages/eslint-config/index.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
const json = (rel) => JSON.parse(read(rel));
const fixture = (name) => fs.readFileSync(path.join(root, 'scripts/test/fixtures/study-log', `${name}.txt`), 'utf8');

test('all five packages pass package-guard', () => {
  assert.deepEqual(checkAll(root), []);
  assert.deepEqual(fs.readdirSync(path.join(root, 'packages')).sort(), ['auth-client', 'eslint-config', 'goal-levels', 'prettier-config', 'tsconfig']);
});

test('package-guard rejects dependencies, install scripts, ranges, privacy, and a missing CHANGELOG entry', () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'guard-')), 'bad');
  try {
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
      name: '@sirloinbh/bad', version: '1.0.0', private: true, files: ['index.js'],
      dependencies: { left: '1.0.0' }, scripts: { postinstall: 'node x.js' }, peerDependencies: { eslint: '^10.0.0' },
      publishConfig: { registry: 'https://registry.npmjs.org' }, repository: { url: 'https://github.com/someone/else' },
    }));
    fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), '# 변경 기록\n\n## 0.9.0\n');
    assert.deepEqual(checkPackage(dir).map((p) => p.replace('packages/bad: ', '')), [
      'must not be private (it is published)',
      'dependencies must be empty',
      'install script "postinstall" is not allowed',
      'peerDependency eslint must be pinned exactly, got ^10.0.0',
      'publishConfig.registry must be https://npm.pkg.github.com',
      'repository must point to sirloinbh/project-standards',
      'files lists index.js, which does not exist',
      'CHANGELOG.md has no "## 1.0.0" entry',
    ]);
  } finally {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true });
  }
});

test('a release tag must match the package version', () => {
  assert.deepEqual(checkTag(root, 'eslint-config/v1.3.1'), []);
  assert.deepEqual(checkTag(root, 'eslint-config/v1.0.1'), ['tag eslint-config/v1.0.1: packages/eslint-config is version 1.3.1']);
  assert.deepEqual(checkTag(root, 'v1.0.0'), ['tag v1.0.0 must look like <package>/v<x.y.z>']);
});

const stub11 = () => ({
  js: { configs: { recommended: { name: 'js-recommended' } } },
  tseslint: { configs: { recommended: [{ name: 'ts-1' }, { name: 'ts-2' }] }, config: (...items) => items },
  globals: { node: { process: 'readonly' }, browser: { window: 'readonly' } },
  reactHooks: { name: 'react-hooks-plugin' },
  prettier: { name: 'prettier' },
});

test('the ESLint factory builds the same config as the apps use today', () => {
  const stub = stub11();
  const config = createConfig(stub);
  assert.deepEqual(config.map((c) => c.name ?? Object.keys(c).join('+')), [
    'ignores',
    'js-recommended',
    'ts-1',
    'ts-2',
    'files+languageOptions+rules',
    'files+rules',
    'files+languageOptions+plugins+rules',
    'safety/no-dangerous-html',
    'safety/no-request-in-sql',
    'prettier',
  ]);
  assert.deepEqual(config[0].ignores, ['**/node_modules/**', '**/dist/**', '.local/**']);
  assert.deepEqual(config[4].rules['@typescript-eslint/no-unused-vars'], ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }]);
  assert.deepEqual(config[6].rules, { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' });
  assert.equal(config[6].files[0], 'frontend/src/**/*.{ts,tsx}');
  // The same rules appear in study-log's eslint.config.mjs today.
  const today = fixture('eslint.config.mjs');
  for (const rule of ["'react-hooks/rules-of-hooks': 'error'", "'react-hooks/exhaustive-deps': 'error'", "argsIgnorePattern: '^_'", "files: ['frontend/src/**/*.{ts,tsx}']"]) assert.ok(today.includes(rule), rule);
  assert.deepEqual(createConfig(stub, { ignores: ['e2e/**'] })[0].ignores.at(-1), 'e2e/**');
});

test('1.1.0: conventions apply everywhere except tool config files, which keep their default export (#243)', () => {
  const config = createConfig(stub11());
  const shared = config[4];
  assert.deepEqual(shared.rules['@typescript-eslint/consistent-type-definitions'], ['error', 'type']);
  assert.equal(shared.rules['no-restricted-syntax'][1].selector, 'ExportDefaultDeclaration');
  assert.deepEqual(config[5], { files: ['**/*.config.{ts,mts,cts,js,mjs,cjs}'], rules: { 'no-restricted-syntax': 'off' } });
  // Without tsconfigRootDir or optional plugins, 1.1.0 adds no type-aware or plugin rules (1.3.0 adds the two safety entries): a 1.0.0 app keeps working.
  assert.equal(config.length, 10);
  assert.ok(!config.some((c) => c.languageOptions?.parserOptions?.projectService));
});

test('1.1.0: tsconfigRootDir turns on the type-aware rules for the source folders only (#244)', () => {
  const config = createConfig(stub11(), { tsconfigRootDir: '/repo' });
  const typed = config.find((c) => c.languageOptions?.parserOptions?.projectService);
  assert.deepEqual(typed.files, ['frontend/src/**/*.{ts,tsx}', 'backend/src/**/*.ts']);
  assert.equal(typed.languageOptions.parserOptions.tsconfigRootDir, '/repo');
  assert.deepEqual(
    Object.keys(typed.rules).filter((r) => typed.rules[r] === 'error'),
    [
      '@typescript-eslint/no-floating-promises',
      '@typescript-eslint/no-misused-promises',
      '@typescript-eslint/await-thenable',
      '@typescript-eslint/no-unnecessary-type-assertion',
      '@typescript-eslint/require-await',
    ],
  );
  assert.equal(typed.rules['require-await'], 'off');
  assert.equal(config.at(-1).name, 'prettier', 'eslint-config-prettier stays last');
});

test('1.1.0: optional plugins add their rules only when the app passes them (#244)', () => {
  const reactRefresh = { configs: { vite: () => ({ plugins: { 'react-refresh': 'rr' }, rules: { 'react-refresh/only-export-components': ['error', { allowConstantExport: true }] } }) } };
  const jsxA11y = { configs: { recommended: { plugins: { 'jsx-a11y-x': 'a11y' }, rules: { 'jsx-a11y-x/alt-text': 'error' } } } };
  const importSort = { rules: {} };
  const config = createConfig({ ...stub11(), reactRefresh, jsxA11y, importSort });
  const byPlugin = (name) => config.find((c) => c.plugins?.[name]);
  assert.deepEqual(byPlugin('react-refresh').files, ['frontend/src/**/*.{ts,tsx}']);
  assert.deepEqual(byPlugin('jsx-a11y-x').files, ['frontend/src/**/*.{ts,tsx}']);
  assert.equal(byPlugin('simple-import-sort').plugins['simple-import-sort'], importSort);
  assert.deepEqual(byPlugin('simple-import-sort').rules, { 'simple-import-sort/imports': 'error', 'simple-import-sort/exports': 'error' });
  assert.equal(config.at(-1).name, 'prettier');
  const custom = createConfig({ ...stub11(), jsxA11y }, { frontendFiles: 'web/**/*.tsx' });
  assert.equal(custom.find((c) => c.plugins?.['jsx-a11y-x']).files[0], 'web/**/*.tsx');
});

test('prettier and tsconfig packages match the files the apps have today', () => {
  assert.deepEqual(json('packages/prettier-config/index.json'), JSON.parse(fixture('prettierrc.json')));
  const base = json('packages/tsconfig/base.json').compilerOptions;
  const frontendToday = JSON.parse(fixture('frontend-tsconfig.json'));
  assert.deepEqual({ ...base, ...json('packages/tsconfig/react-app.json').compilerOptions }, frontendToday.compilerOptions);
  const backendToday = JSON.parse(fixture('backend-tsconfig.json'));
  const backend = { ...base, ...json('packages/tsconfig/node-api.json').compilerOptions };
  assert.equal(backend.outDir, '${configDir}/dist', 'outDir resolves next to the app tsconfig, i.e. backend/dist');
  assert.deepEqual({ ...backend, outDir: 'dist' }, backendToday.compilerOptions);
});


test('the tsconfig strictest preset adds exactly five stricter flags on top of base and is exported (#1335)', () => {
  const preset = json('packages/tsconfig/strictest.json');
  assert.equal(preset.extends, './base.json');
  assert.deepEqual(preset.compilerOptions, {
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    noImplicitOverride: true,
    noFallthroughCasesInSwitch: true,
    noPropertyAccessFromIndexSignature: true,
  });
  const pkg = json('packages/tsconfig/package.json');
  assert.equal(pkg.exports['./strictest.json'], './strictest.json');
  assert.ok(pkg.files.includes('strictest.json'));
  // The existing presets do not change (apps on 1.0.0 behave the same on 1.1.0).
  for (const file of ['base', 'react-app', 'node-api']) assert.equal(JSON.stringify(json(`packages/tsconfig/${file}.json`)).includes('noUnchecked'), false, file);
});

// 1.3.0 (#1346): import boundaries, off by default. The rules were also run through real ESLint against fixture imports (see docs/changes/1346-lint-module-boundaries.md).
const boundaryNames = (config) => config.filter((c) => c.name?.startsWith('boundaries/')).map((c) => c.name);
const importRule = (config, name) => config.find((c) => c.name === name).rules['no-restricted-imports'];

const featureNames = ['', '/depth-2', '/depth-3', '/depth-4', '/depth-5'].map((d) => `boundaries/features-share-only-their-index${d}`);

test('1.3.0: boundaries are off by default and a plain config has no boundary entry', () => {
  assert.deepEqual(boundaryNames(createConfig(stub11())), []);
  assert.deepEqual(boundaryNames(createConfig(stub11(), { boundaries: false })), []);
});

test('1.3.0: boundaries: true adds the route and feature rules, an object adds one group', () => {
  const all = createConfig(stub11(), { boundaries: true });
  assert.deepEqual(boundaryNames(all), ['boundaries/routes-do-not-import-routes', 'boundaries/only-the-app-imports-routes', ...featureNames]);
  const routes = all.find((c) => c.name === 'boundaries/routes-do-not-import-routes');
  assert.deepEqual(routes.files, ['backend/src/routes/**/*.ts']);
  assert.deepEqual(importRule(all, 'boundaries/routes-do-not-import-routes')[1].patterns[0].group, ['./*', '!./shared', '!./shared.js']);
  const others = all.find((c) => c.name === 'boundaries/only-the-app-imports-routes');
  assert.deepEqual(others.ignores, ['backend/src/routes/**', 'backend/src/app.ts', 'backend/src/server.ts']);
  assert.deepEqual(importRule(all, 'boundaries/only-the-app-imports-routes')[1].patterns[0].group, ['**/routes', '**/routes/*']);
  assert.deepEqual(boundaryNames(createConfig(stub11(), { boundaries: { backendRoutes: true } })), ['boundaries/routes-do-not-import-routes', 'boundaries/only-the-app-imports-routes']);
  assert.deepEqual(boundaryNames(createConfig(stub11(), { boundaries: { frontendFeatures: true }, sharedFolders: ['ui'] })), featureNames);
  const custom = createConfig(stub11(), { boundaries: { frontendFeatures: true }, sharedFolders: ['ui'] });
  assert.deepEqual(custom.find((c) => c.name === 'boundaries/features-share-only-their-index').ignores, ['frontend/src/ui/**']);
});

test('1.3.1: the feature rule knows how deep the file is (#1806)', () => {
  const config = createConfig(stub11(), { boundaries: true });
  const refused = (depth, source) => {
    const [pattern] = importRule(config, featureNames[depth - 1])[1].patterns;
    return new RegExp(pattern.regex, 'u').test(source);
  };
  const cases = [
    [1, ['../goals/row', '../goals/sub/index'], ['../goals', '../goals/index', '../goals/index.js', '../lib/api', '../components/ui/card', '../../../shared/contract', './row', 'react']],
    [2, ['../../goals/row'], ['../../components/external-link/external-link', '../../lib/api', '../../goals', '../../goals/index', '../other-folder/row', '../../../../shared/contract']],
    [3, ['../../../goals/row'], ['../../../lib/api', '../../folder/row']],
  ];
  for (const [depth, bad, good] of cases) {
    for (const source of bad) assert.equal(refused(depth, source), true, `${depth}: ${source}`);
    for (const source of good) assert.equal(refused(depth, source), false, `${depth}: ${source}`);
  }
});

test('1.3.0: the icon rule and the boundary patterns share one no-restricted-imports value, because the last entry for a rule wins', () => {
  const icons = { files: ['**/*.{ts,tsx}'], ignores: ['**/lib/icons.ts'], rules: { 'no-restricted-imports': ['error', { paths: [{ name: 'lucide-react', importNames: ['Pen'], message: 'Use EditIcon' }] }] } };
  const config = createConfig(stub11(), { boundaries: true, iconImports: icons });
  assert.ok(config.includes(icons), 'the icon entry itself is kept for files outside the boundary entries');
  for (const name of boundaryNames(config)) {
    const [, options] = importRule(config, name);
    assert.deepEqual(options.paths, icons.rules['no-restricted-imports'][1].paths, name);
    assert.equal(options.patterns.length, 1, name);
  }
  assert.ok(config.indexOf(icons) < config.findIndex((c) => c.name?.startsWith('boundaries/')), 'boundary entries come after the icon entry');
  assert.deepEqual(boundaryNames(createConfig(stub11(), { iconImports: icons })), []);
});

// 1.3.0 (#1409): unsafe HTML and request data in SQL text. Also run through real ESLint against fixtures (docs/changes/1409-lint-unsafe-html-sql.md).
const safetyEntry = (config, name) => config.find((c) => c.name === name);

test('1.3.0: the safety rules are on by default and each keeps the default-export selector, because the last no-restricted-syntax value wins', () => {
  const config = createConfig(stub11());
  const html = safetyEntry(config, 'safety/no-dangerous-html');
  const sql = safetyEntry(config, 'safety/no-request-in-sql');
  assert.deepEqual(html.files, ['frontend/src/**/*.{ts,tsx}']);
  assert.deepEqual(sql.files, ['backend/**/*.ts']);
  for (const entry of [html, sql]) assert.equal(entry.rules['no-restricted-syntax'][1].selector, 'ExportDefaultDeclaration');
  assert.match(html.rules['no-restricted-syntax'][2].selector, /dangerouslySetInnerHTML/);
  assert.match(sql.rules['no-restricted-syntax'][2].selector, /callee\.property\.name="query".*TemplateLiteral.*Identifier\[name=\/\^\(req\|request\)\$\/\]/);
  for (const entry of [html, sql]) assert.deepEqual(entry.ignores, ['**/*.config.{ts,mts,cts,js,mjs,cjs}'], 'tool config files stay exempt');
});

test('1.3.0: frontendFiles moves the HTML rule with it', () => {
  assert.deepEqual(safetyEntry(createConfig(stub11(), { frontendFiles: 'web/**/*.tsx' }), 'safety/no-dangerous-html').files, ['web/**/*.tsx']);
});
