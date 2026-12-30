// Shared ESLint flat config for sirloinbh apps.
// The package imports nothing: the app passes the plugins it installed (peerDependencies),
// so this file has no dependencies and can be tested with stubs.
//
//   import js from '@eslint/js';
//   import tseslint from 'typescript-eslint';
//   import globals from 'globals';
//   import reactHooks from 'eslint-plugin-react-hooks';
//   import prettier from 'eslint-config-prettier';
//   import { createConfig } from '@sirloinbh/eslint-config';
//   export default createConfig({ js, tseslint, globals, reactHooks, prettier }, { tsconfigRootDir: import.meta.dirname });
//
// Optional plugins (1.1.0): reactRefresh (eslint-plugin-react-refresh), jsxA11y (eslint-plugin-jsx-a11y-x) and
// importSort (eslint-plugin-simple-import-sort). Rules for a plugin the app did not pass are left out, so an app
// that has not installed it yet keeps working.
//
// Module boundaries (1.3.0, docs/engineering-handbook.md): the option `boundaries` turns on import rules that keep the
// layers apart, once an app has made its split. `iconImports` takes the entry of iconImportConfig() (design-system) so its
// `no-restricted-imports` paths are merged with the boundary patterns: ESLint keeps only the last value of a rule for a
// file, so two entries for the same rule would silently cancel each other.

export const DEFAULT_IGNORES = ['**/node_modules/**', '**/dist/**', '.local/**'];
export const DEFAULT_TYPED_FILES = ['frontend/src/**/*.{ts,tsx}', 'backend/src/**/*.ts'];
// Tools such as Vite, Vitest, Playwright and ESLint read their config from a default export.
// Unsafe-injection rules (1.3.0, #1409, docs/engineering-handbook.md). `no-restricted-syntax` keeps only the last value for a
// file, so each entry repeats the default-export selector and skips the tool config files through `ignores`.
const DEFAULT_EXPORT = { selector: 'ExportDefaultDeclaration', message: '이름 있는 export를 쓴다. default export는 도구 설정 파일(*.config.*)에만 쓴다.' };
const REQUEST_NAMES = '/^(req|request)$/';
export const NO_DANGEROUS_HTML = {
  selector: 'JSXAttribute[name.name="dangerouslySetInnerHTML"]',
  message: 'dangerouslySetInnerHTML puts raw HTML in the page, so one hole reaches every app on the shared session cookie. Render text or React elements, or sanitize and ask for a reviewed exception.',
};
// A template literal given to `.query()` that uses the request object (`req.query.x`, `req.body.x`, ...). Constant
// fragments such as a column list or a table name are not flagged: they do not read the request.
export const NO_REQUEST_IN_SQL = {
  selector: `CallExpression[callee.property.name="query"][arguments.0.type="TemplateLiteral"] > TemplateLiteral:first-child Identifier[name=${REQUEST_NAMES}]`,
  message: 'Never put request data in the SQL text. Pass it as a parameter: query("... $1", [value]).',
};

export const CONFIG_FILES = ['**/*.config.{ts,mts,cts,js,mjs,cjs}'];
// Folders under frontend/src that every feature may import from; a folder beside them is a feature.
export const DEFAULT_SHARED_FOLDERS = ['components', 'lib', 'test'];
// How many folders below frontend/src the feature rule reaches.
const FEATURE_DEPTH = 5;

// Rules that need type information (#244). They catch promises nobody awaits or handles and casts that do nothing.
export const TYPED_RULES = {
  '@typescript-eslint/no-floating-promises': 'error',
  '@typescript-eslint/no-misused-promises': 'error',
  '@typescript-eslint/await-thenable': 'error',
  '@typescript-eslint/no-unnecessary-type-assertion': 'error',
  'require-await': 'off',
  '@typescript-eslint/require-await': 'error',
};

/**
 * The `no-restricted-imports` rule value for a set of boundary patterns, with the paths and patterns the app already restricts
 * (the icon rule) kept.
 */
function restrictedImports(base, patterns) {
  return ['error', { paths: base.paths ?? [], patterns: [...(base.patterns ?? []), ...patterns] }];
}

/** The boundary entries for the layers that exist in an app (docs/engineering-handbook.md). */
export function boundaryConfigs(options, base = {}, sharedFolders = DEFAULT_SHARED_FOLDERS) {
  const on = options === true ? { backendRoutes: true, frontendFeatures: true } : options || {};
  const entries = [];
  if (on.backendRoutes) {
    entries.push({
      name: 'boundaries/routes-do-not-import-routes',
      files: ['backend/src/routes/**/*.ts'],
      rules: {
        'no-restricted-imports': restrictedImports(base, [
          { group: ['./*', '!./shared', '!./shared.js'], message: 'A route module must not import another route module. Move what they share into a service or routes/shared.ts.' },
        ]),
      },
    });
    entries.push({
      name: 'boundaries/only-the-app-imports-routes',
      files: ['backend/src/**/*.ts'],
      ignores: ['backend/src/routes/**', 'backend/src/app.ts', 'backend/src/server.ts'],
      rules: {
        'no-restricted-imports': restrictedImports(base, [
          { group: ['**/routes', '**/routes/*'], message: 'Only app.ts registers routes. A job, a tool or a script calls a service, never a route module.' },
        ]),
      },
    });
  }
  if (on.frontendFeatures) {
    // A pattern sees only the import path, not where the file is, so each folder depth has its own entry (1.3.1, #1806): from
    // frontend/src/<feature>/a/b.ts another feature is exactly `../../<feature>/<file>`. Fewer `../` stay inside the feature,
    // more leave frontend/src (shared/contract).
    const shared = sharedFolders.map((name) => name.replace(/[^\w-]/g, '\\$&')).join('|');
    for (let depth = 1; depth <= FEATURE_DEPTH; depth++) {
      entries.push({
        name: `boundaries/features-share-only-their-index${depth > 1 ? `/depth-${depth}` : ''}`,
        files: [`frontend/src/${'*/'.repeat(depth)}*.{ts,tsx}`],
        ignores: sharedFolders.map((name) => `frontend/src/${name}/**`),
        rules: {
          'no-restricted-imports': restrictedImports(base, [
            {
              regex: `^(?:\\.\\./){${depth}}${shared ? `(?!(?:${shared})/)` : ''}[^./][^/]*/(?!index(?:\\.js|\\.ts)?$)`,
              message: 'A feature imports another feature only through its index.ts. Shared code belongs in components/ or lib/.',
            },
          ]),
        },
      });
    }
  }
  return entries;
}

/**
 * @param {{ js: any, tseslint: any, globals: any, reactHooks: any, prettier: any, reactRefresh?: any, jsxA11y?: any, importSort?: any }} plugins
 * @param {{ ignores?: string[], frontendFiles?: string, tsconfigRootDir?: string, typedFiles?: string[], boundaries?: boolean | { backendRoutes?: boolean, frontendFeatures?: boolean }, sharedFolders?: string[], iconImports?: { files?: string[], ignores?: string[], rules?: any } }} [options]
 * boundaries: off by default; true turns on both groups of import rules (route modules and features), an object turns on one.
 *   iconImports is the entry of iconImportConfig(); its restricted paths stay in force next to the boundary rules.
 *   tsconfigRootDir turns on the type-aware rules for typedFiles; pass import.meta.dirname of eslint.config.mjs.
 */
export function createConfig(
  { js, tseslint, globals, reactHooks, prettier, reactRefresh, jsxA11y, importSort },
  { ignores = [], frontendFiles = 'frontend/src/**/*.{ts,tsx}', tsconfigRootDir, typedFiles = DEFAULT_TYPED_FILES, boundaries = false, sharedFolders = DEFAULT_SHARED_FOLDERS, iconImports } = {},
) {
  const optional = [];
  // Safety rules (#1409): on for every app. Tool config files are skipped through `ignores`, like the default-export rule.
  optional.push(
    { name: 'safety/no-dangerous-html', files: [frontendFiles], ignores: CONFIG_FILES, rules: { 'no-restricted-syntax': ['error', DEFAULT_EXPORT, NO_DANGEROUS_HTML] } },
    { name: 'safety/no-request-in-sql', files: ['backend/**/*.ts'], ignores: CONFIG_FILES, rules: { 'no-restricted-syntax': ['error', DEFAULT_EXPORT, NO_REQUEST_IN_SQL] } },
  );
  if (tsconfigRootDir) {
    optional.push({ files: typedFiles, languageOptions: { parserOptions: { projectService: true, tsconfigRootDir } }, rules: TYPED_RULES });
  }
  // Vite's preset allows constant exports next to components, which fast refresh handles (#244).
  if (reactRefresh) optional.push({ files: [frontendFiles], ...reactRefresh.configs.vite() });
  if (jsxA11y) optional.push({ files: [frontendFiles], ...jsxA11y.configs.recommended });
  if (importSort) {
    optional.push({
      files: ['**/*.{ts,tsx,js,mjs}'],
      plugins: { 'simple-import-sort': importSort },
      rules: { 'simple-import-sort/imports': 'error', 'simple-import-sort/exports': 'error' },
    });
  }
  // The icon rule goes first and each boundary entry repeats its restricted paths, because the last entry for a rule wins.
  if (iconImports) optional.push(iconImports);
  optional.push(...boundaryConfigs(boundaries, iconImports?.rules?.['no-restricted-imports']?.[1], sharedFolders));
  return tseslint.config(
    { ignores: [...DEFAULT_IGNORES, ...ignores] },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
      files: ['**/*.{ts,tsx,js,mjs}'],
      languageOptions: { globals: globals.node },
      rules: {
        '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
        // Conventions the 8 apps already follow (#243): named exports only, and `type` instead of `interface`.
        '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
        'no-restricted-syntax': [
          'error',
          { selector: 'ExportDefaultDeclaration', message: '이름 있는 export를 쓴다. default export는 도구 설정 파일(*.config.*)에만 쓴다.' },
        ],
      },
    },
    { files: CONFIG_FILES, rules: { 'no-restricted-syntax': 'off' } },
    {
      files: [frontendFiles],
      languageOptions: { globals: globals.browser },
      plugins: { 'react-hooks': reactHooks },
      rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
    },
    ...optional,
    prettier,
  );
}
