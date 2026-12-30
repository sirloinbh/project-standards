# @sirloinbh/eslint-config

The shared ESLint config for sirloinbh apps. The package imports nothing; it takes the plugins the app installed as arguments.

```js
// eslint.config.mjs (centrally managed file)
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';
import { createConfig } from '@sirloinbh/eslint-config';

export default createConfig({ js, tseslint, globals, reactHooks, prettier }, { tsconfigRootDir: import.meta.dirname });
```

- Options
  - `ignores`: extra paths to exclude
  - `frontendFiles`: paths where the React rules apply (default `frontend/src/**/*.{ts,tsx}`)
  - `tsconfigRootDir`: when passed, turns on 5 type-aware rules (1.1.0). Pass `import.meta.dirname` from `eslint.config.mjs`
  - `typedFiles`: paths where the type-aware rules apply (default `frontend/src/**/*.{ts,tsx}`, `backend/src/**/*.ts`)
  - `boundaries`, `sharedFolders`, `iconImports` (1.3.0): see "Module boundaries" below
- Optional plugins (1.1.0): if the app installs one and passes it, its rules are turned on. If it is not passed, it is skipped.

  | Argument | Package | Rules turned on |
  |---|---|---|
  | `reactRefresh` | `eslint-plugin-react-refresh` (`import { reactRefresh } from ...`) | `configs.vite()` (`frontendFiles`) |
  | `jsxA11y` | `eslint-plugin-jsx-a11y-x` | `configs.recommended` (`frontendFiles`) |
  | `importSort` | `eslint-plugin-simple-import-sort` | `simple-import-sort/imports`, `exports` |

- In every file, only `type` is allowed (no `interface`) and default exports are forbidden. Tool config files (`*.config.*`) use a default export.
- The versions in peerDependencies are pinned exactly. The app's `devDependencies` must use the same versions.

## Module boundaries (1.3.0, opt-in)

`createConfig(plugins, { boundaries: true })` turns on import rules for the layers in [docs/engineering-handbook.md](https://github.com/sirloinbh/project-standards/blob/main/docs/engineering-handbook.md). Turn it on after the app has made its split; an app without `backend/src/routes/<feature>.ts` or `frontend/src/<feature>/` folders is not affected.

| Rule | Files | Forbids |
|---|---|---|
| `boundaries/routes-do-not-import-routes` | `backend/src/routes/**` | `./<other>` except `./shared` |
| `boundaries/only-the-app-imports-routes` | `backend/src/**` except `routes/`, `app.ts`, `server.ts` | importing a route module (a job, a tool or a script calls a service) |
| `boundaries/features-share-only-their-index` | `frontend/src/<feature>/**` | `../<other>/<file>` (from a nested folder `../../<other>/<file>` and so on, 1.3.1) except `index` and the `sharedFolders` (`components`, `lib`, `test`) |

`boundaries: { backendRoutes: true }` or `{ frontendFeatures: true }` turns on one group. ESLint keeps only the last value of `no-restricted-imports` for a file, so pass the entry of `iconImportConfig()` as `iconImports` instead of adding it as a second entry: its icon paths are merged into the boundary rules.
