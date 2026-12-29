# 1777. A Dependabot merge gets a CI run on main, and a deploy that waits too long is reported

## What was found (2026-12-29)

- In every public repo checked (money-ledger, study-log, home, shared-auth, workout-memo, plan-routine), `dependabot-auto-merge` never started: all runs ended with `startup_failure`. GitHub does not start `pull_request_target` workflows in a public repo by default. Dependabot PRs there were merged by hand, which makes a normal push run.
- In the private job-hunt the workflow starts, and a merge made with its token would create no CI run on main.

## What changed

| File | Content |
|---|---|
| `dependabot-auto-merge.yml` (app and service) | Runs on `pull_request`; the `permissions` key gives the token write access for a Dependabot PR. It waits for the merge (up to 40 minutes) and then starts `ci.yml` on `main` |
| `ci.yml` (app, service and the inlined one) | Can be started with `workflow_dispatch` |
| `reusable-app-ci.yml`, `reusable-service-ci.yml` | A run on `main` that was started by hand pushes the images too |
| `deploy/autodeploy.sh` | A commit with no finished CI for 60 minutes (`AUTODEPLOY_PENDING_LIMIT`, in seconds) sends a fail signal instead of "waiting for CI" |
| ADR-0037 | The new behaviour |

## Effect to know about

The automatic merge of patch and minor updates was decided on 2026-12-22, also for apps where a merge is a production deploy, but it has not worked in the public repos until now. After the sync it starts working there.

## Not checked

- A real Dependabot PR with the new workflow. The merge step is tested with a fake `gh`.
