# 1778. The Dependabot merge without auto-merge no longer waits for itself

`dependabot-auto-merge.yml` (apps and services) has a second path for private repos, where GitHub offers no auto-merge. It ran `gh pr checks --watch` inside its own job, and that job is a check of the same PR, so it could only end at the 45-minute timeout.

- The step polls `gh pr checks --json` every 30 seconds and leaves out the checks of its own workflow.
- It needs CI's `verify` and `docker-build` to be in the list, because the list is incomplete early in a run. A skipped check counts as passed, as in branch protection.
- It merges with `--match-head-commit`, so a push after the check is not merged unseen.
- The token gets `checks: read` and `statuses: read`. Permissions that a workflow does not list are off, and `gh pr checks` reads both in a private repo.

**Not seen in a real run:** job-hunt has had no Dependabot PR yet, and shared-security and shared-billing do not have the workflow on `main` (checked 2026-12-30). The test runs the step with a fake `gh` and real `jq`; look at the first Dependabot PR in job-hunt.
