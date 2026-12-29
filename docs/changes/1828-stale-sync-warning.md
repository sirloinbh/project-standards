# 1828. The compliance report warns about repos that wait for a sync

## Why

shared-security and shared-billing had missed 12 days of central changes, including the backup upload fix (#1754), and no report said so. The sync never opened a PR in them, so there was no old PR to notice. Two causes:

- The sync App `project-standards-sync` is not installed on these two repos, so a sync that reaches them cannot write there. This was found in the past sync logs after the first version of this record, which named only the second cause.
- They are in the last sync wave, and wave 2 often ended red, which holds the last wave.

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

- job-hunt already has the current `backup.sh`. shared-security and shared-billing need their sync PR, which waits for two owner steps: installing the App on both repos, and the Actions budget of private repos.
- #1799 is done, and the report is published again.
