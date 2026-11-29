# #1244 Release check: give knip a placeholder test database URL

- Issue: [#1244](https://github.com/sirloinbh/project-standards/issues/1244)
- Branch: `fix/1244-release-check-knip-env`
- Related: #1233 (knip in the release check), #1243 (the v1.1.0 pin PR)

## Cause

The v1.1.0 pin PR #1243 failed `design-system-release-check` at **knip** in the five knip-strict apps. knip loads each app's `playwright.config.ts`, which stops with "Set E2E_DATABASE_URL or TEST_DATABASE_URL" when neither is set. knip then reported `e2e/smoke.spec.ts` as an unused file and `@axe-core/playwright` as an unused devDependency. App CI sets `E2E_DATABASE_URL`, so the apps pass there; the release check (#1233) did not.

## Changes - 2026-11-29

- `scripts/release-app-check.mjs`: a step can carry environment variables; the knip step runs with `E2E_DATABASE_URL=postgres://knip:knip@localhost:5432/knip` (`KNIP_ENV`). knip only reads the config, nothing connects. Other steps keep the plain environment.
- `scripts/test/release-app-check.test.mjs`: the knip step gets `KNIP_ENV`, the lint step gets no extra variables.

## Verification

- `node --test scripts/test/release-app-check.test.mjs`: 9 pass.
- `npm run check`: see the PR.
- After merging, #1243's release check is rerun.
