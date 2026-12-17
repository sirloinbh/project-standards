# Per-user settings: time zone, units and currency (#1327)

The apps assume the owner: Seoul time, kg and won. A new user picks their own. The shared part is one centrally managed file, synced only to apps with `features.userSettings` (templates/user-settings). The table is per-user data, so it follows [user-data.md](user-data.md).

| File | What it does |
|---|---|
| `backend/src/standard/user-settings.ts` | `USER_SETTINGS_SQL` (the `user_settings` table), `parseSettings`, `readSettings(db, userId)`, `saveSettings(db, userId, settings)`, `settingsHandlers(db)` (`get` and `put`), `DEFAULT_SETTINGS` |
| `frontend/src/lib/user-settings.ts` | `getSettings()` and `saveSettings(settings)` for `/api/settings`, `suggestSettings()` (the browser's time zone, the owner's defaults for the rest) to prefill the first-run form, and formatters: `formatWeight`, `displayWeight`, `toKg`, `formatMoney`, `formatDateTime`, `todayIn` |

## Values

| Setting | Allowed | Default (the owner's) |
|---|---|---|
| `timeZone` | an IANA name that `Intl` knows, for example `Asia/Seoul` | `Asia/Seoul` |
| `weightUnit` | `kg` or `lb` | `kg` |
| `currency` | a 3-letter upper-case code, for example `KRW` | `KRW` |

All three are required on save; a bad value is 400 with one message. A user who has saved nothing reads the defaults, so existing behaviour does not change. Stored values are always the base unit (kg, the app's own currency amounts); the setting only changes what is shown and typed. Converting is the app's formatting layer, not this file.

## API

`GET /api/settings` answers `{ settings, saved }`. `saved: false` is the signal for the first-run guide: the app shows its short guide and an example, and the settings form with the defaults filled in. `PUT /api/settings` saves and answers the same shape with `saved: true`. Without `req.user` both answer 401.

## Adopting it in an app

1. Turn `features.userSettings` on in `registry/projects.json` after the shared sign-in (#1320) sets `req.user`; the next sync PR delivers the file.
2. Put `USER_SETTINGS_SQL` in the next migration, with the row-level security of [user-data.md](user-data.md) (`user_id` is already this table's key).
3. Mount `settingsHandlers(pool)` at `/api/settings`.
4. In the frontend, call `getSettings()` once at start. While `saved` is false show the first-run guide with a short example and the settings form filled from `suggestSettings()`; on submit call `saveSettings(...)` and then `trackAction('onboarding-done')` from `lib/feedback.ts` (docs/feedback.md), which gives adoption per opened app in the daily report. Show dates with `formatDateTime` or `todayIn`, weights with `formatWeight` (type them back with `toKg`), and amounts with `formatMoney`.

Not in these files: the empty-state guide text and screens of each app. They are app work and wait for #1321 (per-user data), so #1327 stays open for them.
