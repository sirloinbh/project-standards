# #1327 Per-user settings: turn on for plan-routine, cert-manager and life-journal

- Issue: https://github.com/sirloinbh/project-standards/issues/1327
- Branch: `feat/1327-user-settings-three-apps`

## Changes

- `registry/projects.json`: `features.userSettings` true for plan-routine, cert-manager and life-journal. All three already have the stage-2 per-user migration (`user_scope`). The next sync PR delivers `backend/src/standard/user-settings.ts` and `frontend/src/lib/user-settings.ts` to each.

## Not done

- The app work (migration, `settingsHandlers`, first-run guide, empty states) follows in each app repo: plan-routine#499, cert-manager#363, life-journal#403.
