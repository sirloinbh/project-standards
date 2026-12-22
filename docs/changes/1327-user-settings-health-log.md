# #1327 Per-user settings: turn on for health-log

- Issue: https://github.com/sirloinbh/project-standards/issues/1327
- Branch: `feat/1327-user-settings-health-log`

## Changes

- `registry/projects.json`: `features.userSettings` true for health-log. Its stage-2 per-user migration (`038_user_scope.sql`) is merged and deployed. The next sync PR delivers `backend/src/standard/user-settings.ts` and `frontend/src/lib/user-settings.ts`.
- `scripts/test/fixtures/sync-snapshot.json`: the two new delivered files for health-log.

## Not done

- The app work (migration, `settingsHandlers`, first-run guide, empty states) follows in health-log#499.
