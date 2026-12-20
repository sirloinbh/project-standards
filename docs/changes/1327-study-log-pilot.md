# #1327 Per-user settings: turn on for study-log (pilot)

- Issue: https://github.com/sirloinbh/project-standards/issues/1327
- Branch: `feat/1327-study-log-user-settings`

## Changes

- `registry/projects.json`: `features.userSettings` true for study-log only (user choice A, 2026-12-20). The next sync PR delivers `backend/src/standard/user-settings.ts` and `frontend/src/lib/user-settings.ts` to study-log.

## Not done

- study-log app work (migration, `settingsHandlers`, first-run guide, EmptyState screens) follows in `sirloinbh/study-log`. Other apps get one card each after their stage-2 per-user PR.
