# #1327 Per-user settings: turn on for workout-memo

- Issue: https://github.com/sirloinbh/project-standards/issues/1327
- Branch: `feat/1327-user-settings-workout-memo`

## Changes

- `registry/projects.json`: `features.userSettings` true for workout-memo. Its stage-2 per-user migration (`028_user_scope`) is deployed and verified (workout-memo#687, #707). The next sync PR delivers `backend/src/standard/user-settings.ts` and `frontend/src/lib/user-settings.ts`.
- `scripts/test/fixtures/sync-snapshot.json`: the two delivered files for workout-memo.

## Not done

- The app work (migration, `settingsHandlers`, first-run guide, empty states) follows in workout-memo#691.
