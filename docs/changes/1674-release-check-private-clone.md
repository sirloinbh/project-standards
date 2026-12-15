# #1674 Clone private app repos in the design-system release check

- Issue: https://github.com/sirloinbh/project-standards/issues/1674
- Branch: `fix/1674-release-check-private-clone`
- User decision 2026-12-16 (option D on #1673): use the existing sync GitHub App; no new secret, no skipped repo.

## Why

`scripts/release-app-check.mjs` cloned every app anonymously. job-hunt is private, so `app (job-hunt)` failed with "could not clone" and the pin PR for design-system v1.9.0 (#1673) could not pass `design-system-release-check`.

## Changes

| File | Change |
|---|---|
| `scripts/lib/github-app.mjs` | `getInstallationToken` takes an optional `permissions` object |
| `scripts/release-app-check.mjs` | `cloneToken` mints an installation token for the one app repo with `contents: read`, masks it (`::add-mask::`) and removes `SYNC_APP_ID` and `SYNC_APP_PRIVATE_KEY` from the environment before any app step runs; `makeClone` sends it as `http.https://github.com/.extraheader` through `GIT_CONFIG_*` variables (not in the URL, the arguments or `.git/config`) and scrubs it from clone errors. No App settings, or an App that cannot reach the repo: anonymous clone with a warning |
| `.github/workflows/design-system-release-check.yml` | The app step gets `vars.SYNC_APP_ID` and `secrets.SYNC_APP_PRIVATE_KEY` |
| `scripts/test/release-app-check.test.mjs` | Tests for the header, the arguments, masking, the key removal, the fallback and the workflow |

## Notes

- Pull requests from forks get no secrets, so their clone stays anonymous (the job already skips forks).
- The token is short-lived (an hour) and limited to one repository and read access.
