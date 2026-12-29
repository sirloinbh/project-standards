# 1808. A reverted central change closes its open sync PRs

- When the standards match a repo's default branch again, an open sync PR still carries the withdrawn change. The sync now comments on it, closes it and deletes its branch. Before, it stayed open without a word and could still be merged.
- A PR with a commit added by hand is not closed. It gets a comment that says not to merge it as it is, and the sync log shows a warning on every sync until it is closed.
- Such a kept PR does not hold the later waves (#1781): there is nothing to verify in that repo.
- Files: `scripts/lib/sync-pr.mjs`, `scripts/sync.mjs`, `docs/design.md`.
