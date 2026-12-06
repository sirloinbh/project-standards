# Turn on the design-system icon import rule in the managed ESLint config (#1406)

## Why

`frontend/src/lib/icon-rules.mjs` arrives in every app with the design-system release, but nothing turned it on, so a `lucide-react` icon that `lib/icons.ts` already covers could still be imported directly.

## Changes

| File | Change |
|---|---|
| `templates/app/eslint.config.mjs.tmpl` | Imports `iconImportConfig` from `./frontend/src/lib/icon-rules.mjs` and passes `iconImports: iconImportConfig({ ignores: ['**/lib/icons.ts', '**/lib/apps.ts'] })`. It goes through the option (eslint-config 1.3.0), not a second entry, so the boundary rules (#1346) and the icon rule are merged. `lib/apps.ts` is generated from the registry `icon`, so it is exempt |
| `scripts/test/templates.test.mjs` | The rendered config passes the option and has no second `iconImportConfig` entry |

## Found while linting the apps

The rule was run with real ESLint in all 11 apps. Six had direct imports the rule flags (study-log, mock-trading, dev-career-portfolio, news-digest, cert-manager, money-ledger). Each was fixed first in its own PR (study-log#700, mock-trading#84, dev-career-portfolio#430, news-digest#83, cert-manager#337, money-ledger#515), so the sync PRs pass lint. workout-memo, health-log, home and plan-routine were already clean; life-journal only failed in the generated `lib/apps.ts`, which is now exempt.

## Left for #1346

The versions.json raise to `@sirloinbh/eslint-config` 1.3.0 was already done. The scaffold fixture test for a forbidden boundary import needs real ESLint, which this repository does not install.
