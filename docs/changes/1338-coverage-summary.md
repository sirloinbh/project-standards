# #1338 Show test coverage in the PR summary, with an optional floor

## Change

- `scripts/coverage-summary.mjs` (vendored to apps as `.standards/coverage-summary.mjs`): reads the report of `node --test --experimental-test-coverage` or Vitest's json-summary, prints the line, branch and function numbers, adds a row to the job summary, and exits 1 when line coverage is below a floor.
- `reusable-app-ci.yml`: new input `coverage-floor` (default 0, report only) and a verify step that measures the backend, and the frontend when `@vitest/coverage-v8` is installed.
- `templates/index.json`: delivers the script to the apps.
- `scripts/test/coverage-summary.test.mjs`: parsing, the floor, and the command line. Lowering coverage below a set floor fails the job.

## Not done here

- The per-app `coverageFloor` in the registry and its wiring in `ci.yml.tmpl`: waits on the coordinator's answer about editing the registry.
- Frontend coverage needs `@vitest/coverage-v8` in an app (a package install under the dependency policy); the CI step picks it up as soon as an app adds it.
- The numbers in the metrics report (#1306) come with that card.

## Verification

- `npm run check`; `UPDATE_SNAPSHOT=1 npm test` for the new delivered file (one file per app).
