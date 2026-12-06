# Lint fixtures for the managed rules in the scaffold CI job (#1346, #1406)

## Why

The boundary rules (#1346) and the icon rule (#1406) were only checked by hand with real ESLint. A change to `@sirloinbh/eslint-config`, the icon rules or the managed config could silently turn them off.

## Changes

| File | Change |
|---|---|
| `scripts/scaffold-lint-fixtures.mjs` | Writes fixture sources into a checkout, lints them with that checkout's own ESLint, removes them, and reports each fixture that did not behave as expected: a forbidden `lucide-react` icon, a route importing a route, a job importing a route, a feature importing another feature's internals must fail `no-restricted-imports`; `./shared`, a feature index, `lib` and an icon from `lib/icons` must pass. The files are real because the type-aware rules need files the tsconfig includes |
| `.github/workflows/ci.yml` | In `scaffold-tests`, after `npm install`: turn `boundaries` on in the scaffold's `eslint.config.mjs`, then run the script |
| `scripts/test/scaffold-lint-fixtures.test.mjs` | Fixture shape and the CI wiring (no ESLint in this repository) |

## Checked

The script passes against a real app checkout (study-log, eslint-config 1.3.0) with the new managed config and boundaries on, and reports four failures with the previous config. `npm run check` passes. The CI step itself runs for the first time in this PR.

## Closes #1346

`versions.json` already holds `@sirloinbh/eslint-config` 1.3.0 (tag pushed), the template passes the boundaries flag, and this is the fixture test.
