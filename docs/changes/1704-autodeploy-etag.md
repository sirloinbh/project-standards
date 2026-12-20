# Autodeploy stops exhausting the GitHub API limit (#1704)

## What changed

- `templates/deploy/deploy/autodeploy.sh.tmpl`: the workflow-runs answer is fetched with the stored ETag (`If-None-Match`). `.autodeploy-runs` holds `<commit> <etag>` on its first line and the answer after it. A 304 answer does not count against the unauthenticated limit, and the stored answer is used. A new commit ignores the stored ETag. A failed request still ends with the #871 journal line and signal.
- `templates/deploy/deploy/autodeploy.timer.tmpl`: `RandomizedDelaySec=30s`, so the apps' timers do not call GitHub in the same second.
- `scripts/test/autodeploy-journal.test.mjs`: a test for the 200, 304 and new-commit cases with a fake `curl`.

## Why

On 2026-12-20 five apps stayed on an old commit for over two hours: all 11 autodeploy timers share one server IP (60 unauthenticated calls an hour) and each called the runs endpoint every 2 minutes while CI was pending, so GitHub answered 403.

## After the sync

The script reaches each app by sync. The timer unit file is installed on the server by `deploy/install-*` (a user step if it needs sudo); until then only the ETag part applies.

## Checks

`npm run check`; the new test runs where bash, flock, git and python3 exist (CI).
