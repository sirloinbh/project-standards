# #1327 Browser side of per-user settings and first-run adoption count

## Change
- `templates/user-settings/frontend/src/lib/user-settings.ts` (new, synced only to apps with `features.userSettings`): `getSettings`, `saveSettings`, `suggestSettings`, and the formatters `formatWeight`, `displayWeight`, `toKg`, `formatMoney`, `formatDateTime`, `todayIn`.
- `docs/user-settings.md`: the new file, and the adoption step for the first-run guide with `trackAction('onboarding-done')` (the usage counts of #1328) as the adoption measure per opened app.
- `scripts/test/frontend-user-settings.test.mjs`: fake-fetch tests and unit and time zone conversions.

## Not changed
The empty-state guide screens per app are app work and wait for per-user data (#1321). No app has `features.userSettings` on yet, so no sync PR changes today.
