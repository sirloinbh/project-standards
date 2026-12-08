# #1567 Fail the sync when the target repo tree listing is truncated

`syncTarget` lists the target's default branch with `git/trees/<sha>?recursive=1`. GitHub cuts that listing at about 100,000 entries or 7 MB and sets `truncated: true`; the sync ignored the flag, so existing files looked new, the manifest looked absent and removals were skipped. It now throws an error naming the repo, and `apply` reports that target as `failed`. Nothing is written to the target.
