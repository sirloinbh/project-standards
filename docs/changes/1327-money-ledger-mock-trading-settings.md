# #1327 Per-user settings: turn on for money-ledger and mock-trading

- Issue: https://github.com/sirloinbh/project-standards/issues/1327
- Branch: `feat/1327-user-settings-money-ledger-mock-trading`

## Changes

- `registry/projects.json`: `features.userSettings` true for money-ledger and mock-trading, following the study-log pilot (#1327). The next sync PRs deliver `backend/src/standard/user-settings.ts` and `frontend/src/lib/user-settings.ts` to both apps.

## Not done

- App work (migration, `settingsHandlers`, first-run guide, empty states) follows in money-ledger#543 and mock-trading#104.
