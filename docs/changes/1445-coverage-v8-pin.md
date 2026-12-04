# #1445 `@vitest/coverage-v8` is a managed opt-in frontend pin

## Why

The CI coverage step (#1338) measures the frontend only when `@vitest/coverage-v8` is installed, and no app had it. The user allowed the install under #629 and prefers a managed pin.

## Changes

| File | Change |
|---|---|
| `versions.json` | `optionalDependencies.frontend.devDependencies`: `@vitest/coverage-v8` 5.0.3, equal to `vitest` |
| `templates/app/knip.json` | `ignoreDependencies` lists it: it is used only through the `--coverage` flag in CI, so knip would call it unused |
| `docs/dependency-policy.md`, `docs/versions.md` | Policy row; generated table |

## How an app opts in

`npm install --save-dev --save-exact --ignore-scripts @vitest/coverage-v8@5.0.3` in the app, with the lockfile in the same commit. From then on the pin is managed like `@testing-library/user-event`, and CI adds frontend numbers to the job summary.

## Tests

`npm run check`; `UPDATE_SNAPSHOT=1 npm test` for the changed `knip.json` content, if the snapshot lists content.
