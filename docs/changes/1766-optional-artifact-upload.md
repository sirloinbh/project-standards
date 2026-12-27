# Keep the app CI running when an optional artifact upload fails (#1766)

When the account's artifact storage quota was full, the SBOM upload failed and `ci / verify` stopped before the migrations and `npm run check`. job-hunt's sync PR went red this way, which also held back the later sync waves.

## What changed

- `.github/workflows/reusable-app-ci.yml`: a failed upload of `sbom` or `lighthouse-report` no longer fails the job. A step after each one prints a workflow warning. The Playwright and screenshot uploads are unchanged: they run only after a test has already failed.
- `scripts/test/license-check.test.mjs`: checks both uploads and their warnings.
- `docs/dependency-policy.md`: says a failed SBOM upload is a warning.

## Still open on #1766

- The owner decides how to free the storage quota.
- job-hunt's CI and a full sync are checked after this reaches main.

## Verification

- `node --test scripts/test/license-check.test.mjs` passes. The full `npm run check` runs in the PR's CI.
