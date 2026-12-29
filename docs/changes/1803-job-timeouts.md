# 1803. Every workflow job has a time limit

## Why

Only four jobs had `timeout-minutes`. A job that hangs runs for GitHub's default of 6 hours. On `main` the CI concurrency group does not cancel, so later runs wait behind it and the server gets no new image.

## What changed

| Job | Limit in minutes |
|---|---|
| `verify`, `e2e`, `e2e-visual`, `image-push` (app and service CI) | 30 |
| `docker-build`, infra `validate`, `check`, `scaffold-tests` | 20 |
| `changes`, release check `detect` and its gate job | 5 |
| Other jobs | 10 to 30 |

`scripts/check-workflows.mjs` now fails when a job with `runs-on` has no `timeout-minutes`, for every workflow file and template. A job that calls a reusable workflow cannot take a limit, so it is skipped.

The limits leave room: in the last 100 runs of workout-memo and money-ledger, the longest whole CI run took 19 minutes, waiting time included.

## Verification

- `scripts/test/workflows.test.mjs` and the fast checks pass locally. The full run is in CI, because this PC was short of memory.

## Not checked

- A job that really hangs until its limit.
