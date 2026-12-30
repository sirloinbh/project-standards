# Changelog

## 1.3.1

- `boundaries/features-share-only-their-index` works from nested folders (#1806). It refused `../../components/...`, `../../../shared/contract` and imports between two folders of one feature; it still refuses `../../<other-feature>/<file>`. The rule has one entry per folder depth (up to 5 folders below `frontend/src`), named `.../depth-2` and so on. No change for an app that leaves `boundaries` off.

## 1.3.0

- Adds the option `boundaries` (off by default; `true`, or `{ backendRoutes, frontendFeatures }`) that keeps the layers apart with `no-restricted-imports` (#1346, docs/engineering-handbook.md): a route module may not import another route module (only `./shared`), only `app.ts` and `server.ts` may import route modules, and a feature folder under `frontend/src` may import another feature only through its `index`. `sharedFolders` (default `components`, `lib`, `test`) are the folders every feature may import from.
- Adds the option `iconImports` that takes the entry of `iconImportConfig()` (design-system). ESLint keeps only the last value of a rule, so the entry and the boundary rules are merged into one `no-restricted-imports` value; the icon paths stay in force in the boundary entries.
- Two rules that are on for every app (no option) (#1409): `dangerouslySetInnerHTML` fails lint in the frontend files, and a template literal given to `.query()` that uses the request object (`req.query.x`, `req.body.x`) fails lint in `backend/**/*.ts`. Each `no-restricted-syntax` entry repeats the default-export selector, because ESLint keeps only the last value. The 8 apps and the shared services have 0 violations; constant fragments such as a column list or a table name are not flagged.
- Nothing else changes for an app that passes neither option.

## 1.2.0

- Peer dependencies raised to `eslint` 10.15.0 and `typescript-eslint` 8.73.0, so apps can resolve `minimatch` 11 and clear GHSA-g3hv-75wg-m249 (#985). No rule changes.

## 1.1.0

- All files: `@typescript-eslint/consistent-type-definitions: type`, and default exports are forbidden (`no-restricted-syntax`). Tool config files (`*.config.*`) use a default export (#243). The 8 apps have 0 violations.
- When the option `tsconfigRootDir` is passed, 5 type-aware rules are turned on for `frontend/src` and `backend/src` (option `typedFiles`): `no-floating-promises`, `no-misused-promises`, `await-thenable`, `no-unnecessary-type-assertion`, and `require-await` (#244). If it is not passed, they stay off.
- Accepts the optional plugin arguments `reactRefresh` (eslint-plugin-react-refresh, Vite config), `jsxA11y` (eslint-plugin-jsx-a11y-x recommended), and `importSort` (eslint-plugin-simple-import-sort). Rules for plugins that are not passed are not added, so apps that have not installed them yet keep working as before (#308).

## 1.0.0

- First version. Provides the same rules as the 8 apps' existing `eslint.config.mjs` as a factory (`createConfig`) (#65).
