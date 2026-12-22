# Authenticate the autodeploy poll with the ops token (#1751)

`deploy/autodeploy.sh` now reads `/sirloinbh/shared/github-ops-token` through `deploy/ssm-get.sh` before the workflow-runs call and sends it to curl on standard input (`-K -`), never as an argument and never printed. The 13 autodeploy timers share one server IP, and the 60 unauthenticated calls an hour ran out after a burst of merges, so every poll answered 403 for an hour. With a token the limit is 5000. The ETag handling of #1704 stays. Without a token or when SSM fails, the call is unauthenticated as before.

User step to check: the token needs read access to Actions on the app repos (fine-grained: Actions: read). If a poll still shows 403 or 404 after the sync, add that permission to the token.

Test: `scripts/test/autodeploy-journal.test.mjs` (token on stdin and absent from arguments and output; no token, no header). It needs `flock`, so it runs in CI, not on Windows.
