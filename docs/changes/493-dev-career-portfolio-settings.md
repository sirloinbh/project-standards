# Per-user settings: turn on for dev-career-portfolio

- Issue: https://github.com/sirloinbh/dev-career-portfolio/issues/493 (follow-up of project-standards#1327)
- Branch: `feat/493-user-settings-dev-career-portfolio`

## Changes

- `registry/projects.json`: `features.userSettings` true for dev-career-portfolio, following the study-log pilot (#1327) and #1701. The next sync PR delivers `backend/src/standard/user-settings.ts` and `frontend/src/lib/user-settings.ts` to the app.
- `scripts/test/fixtures/sync-snapshot.json`: the two new files in the dev-career-portfolio list.

## Not done

- App work (migration, `settingsHandlers`, first-run guide, empty states) follows in dev-career-portfolio#493.
