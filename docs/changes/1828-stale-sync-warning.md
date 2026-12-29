# 1828. The compliance report warns about repos that wait for a sync

## Why

shared-security and shared-billing had missed 12 days of central changes, including the backup upload fix (#1754), and no report said so. They are in the last sync wave. Wave 2 kept ending red, so the sync never opened a PR in them: there was no old PR to notice.

## What changed

- For each repo the report compares the manifest with what a sync would write now. A central commit that does not change the repo does not count.
- "Central commit synced from" shows `△ N days behind` when a change has waited 3 days or more. "Open sync PR" shows `△` when the PR is 3 days old or more.
- A new section, "Waiting for a sync", lists these repos and says whether a sync PR is open. Each one adds one `△` to the trend.
- `compliance.yml` checks out the full history, which the age needs. If the age or the plan cannot be read, the cell says so and the rest of the report is still written.
- Files: `scripts/lib/sync-age.mjs` (new), `scripts/lib/compliance.mjs`, `scripts/lib/ops.mjs`, `scripts/compliance.mjs`, `docs/design.md`.

## Verification

- `node --test` for the new `scripts/test/sync-age.test.mjs` and the seven related test files.
- Run against the real manifests on 2026-12-29: shared-security 15 waiting items for 12 days, shared-billing 15 for 12 days, job-hunt and shared-auth 0 days.

## Still open on #1828

- job-hunt already has the current `backup.sh`. shared-security and shared-billing need their sync PR, which waits for the Actions budget of private repos.
- The daily report itself is not published until #1799 is done.
