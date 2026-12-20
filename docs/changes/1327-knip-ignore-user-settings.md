# #1327 Keep knip quiet about the delivered user-settings helper

- Issue: https://github.com/sirloinbh/project-standards/issues/1327
- Branch: `fix/1327-knip-ignore-user-settings`

## Changes

- `scripts/lib/sync-plan.mjs`: `templates/user-settings/` joins the kit sources, so the sync adds `frontend/src/lib/user-settings.ts` to the `ignore` list of the app's `knip.json`. The helper exports weight and money functions that an app uses only when its screens adopt them; money-ledger#545 failed `knip` on those unused exports.
- `scripts/test/knip.test.mjs`: the expected patterns include the new file.

## Rollback

Revert the PR; the next sync removes the ignore entry again.
