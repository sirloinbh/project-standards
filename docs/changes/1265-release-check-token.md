# #1265 Authenticate the design-system check read in the release check

## Change

- `scripts/release-app-check.mjs`: `verifyRelease` sends `GITHUB_TOKEN` (or `GH_TOKEN`) as a bearer token when one is set, and keeps the anonymous call otherwise.
- `.github/workflows/design-system-release-check.yml`: the `--verify-release` step passes `github.token`. Reading check runs of a public repo needs no extra permission.
- `scripts/test/release-app-check.test.mjs`: the header is sent with a token and absent without one.

## Why

On pin PR #1264 the `detect` job failed with a 403 from the anonymous rate limit (60 requests an hour, shared by the runner's IP). A re-run passed without any change.

## Verification

- `node --test scripts/test/release-app-check.test.mjs` and `npm run check`.
