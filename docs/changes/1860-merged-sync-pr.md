# 1860. A sync PR merged during the wait no longer stops the later waves

## What changed

- `waitForChecks` in `scripts/lib/sync-waves.mjs` reads the check runs of the commit the sync pushed, not of the branch. Merging a PR deletes its branch, and GitHub then answers 422 for the branch name.
- On each poll it also reads the PR. A merged PR counts as green, and this is asked first, because a merge can cancel runs that were still going. A PR that was closed without a merge is red and holds the later waves, also when its checks are green.
- `syncTarget` returns the commit `sha`. The automatic merge (`sync-merge.mjs`) reads the checks of the same commit it then merges.

## Verification

- `scripts/test/sync-waves.test.mjs`: the branch disappears after a merge during the wait and wave 2 still starts; this test fails without the change. A closed PR holds wave 2.
- One more GitHub request per PR and poll (every 30 seconds).
