# #1321 Turn on the per-user data pattern for study-log, life-journal, cert-manager and plan-routine

- Issue: https://github.com/sirloinbh/project-standards/issues/1321 (epic; app cards study-log#577, life-journal#323, cert-manager#276, plan-routine#399)
- Branch: `chore/1321-enable-user-data-four-apps`

## Changes

- `registry/projects.json`: `features.userData: true` for the four apps, so the next sync PR delivers `backend/src/standard/user-data.ts` (templates/user-data, #1350) to them.
- Generated docs and the sync snapshot follow from that.

## Not done

- No app uses the file yet. Each app card adopts it in its own PR, which waits for a merge confirmation because it runs a production migration.
