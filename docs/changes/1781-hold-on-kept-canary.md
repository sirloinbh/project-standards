# 1781. A kept canary PR holds the later sync waves

- A sync PR that has a commit added by hand is left as it is (`kept`), so it never tested the new central change. In every wave but the last it now counts as not verified: the later waves are held, and the warning and the comment on the central PR name the PR to merge first.
- Before, a kept workout-memo PR (the only app in wave 1) let an untested change go to the other 11 apps.
- After merging the named PR, run the `sync` workflow by hand or wait for the next central merge. `all_waves` still syncs everything at once.
- Files: `scripts/sync.mjs`, `scripts/lib/sync-waves.mjs`, `docs/design.md`.
