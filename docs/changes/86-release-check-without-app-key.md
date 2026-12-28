# Run the release check without the sync App key (sirloinbh/shared-security#86)

## What changed

| File | Content |
|---|---|
| `.github/workflows/design-system-release-check.yml` | The job that installs and tests the apps gets no sync App setting. The `job-hunt` entry alone gets the secret `RELEASE_CHECK_READ_TOKEN` |
| `scripts/release-app-check.mjs` | Mints no App token; reads `APP_READ_TOKEN` and removes it from the environment before the app steps |
| `scripts/release-app-check.mjs` | For a private app (`PRIVATE_APPS`) the summary and log show pass or fail and the failed step name only |
| `scripts/test/release-app-check.test.mjs` | The release check references no App setting, and no workflow job with the App key installs packages or runs app code |
| `docs/user-steps.md` | Step 19 |

## Decisions

- The card proposed a first job that uploads the app source as an artifact. This repo is public, so its artifacts are readable by others, and `job-hunt` is private: that would publish its source. GitHub also refuses to pass a masked token between jobs.
- So the app job has its own credential that can do no more than read the one repo it already holds on disk.

## Sync App key rotation

Recommended once. Runs since #1674 had the key in the job that installs app dependencies. There is no sign that it was read.

## Checks

- `node --test scripts/test/release-app-check.test.mjs`
- `npm run check`
- Not run: the `app` jobs, which run only on a PR that changes the `design-system` pin.
