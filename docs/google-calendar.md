# Google Calendar sync parts (#1723)

An app that writes its plans to a Google calendar of its own uses three centrally managed files instead of its own copy. They come from study-log (study-log#366) and are synced only to apps with `features.googleCalendar` (templates/google-calendar). They need no package.

| File | What it does |
|---|---|
| `backend/src/standard/google-calendar.ts` | `googleCalendarClient({ calendarName, scopes?, fetch? })`: sign-in address, code exchange, access token, revoke, create a calendar, and insert, check, update and delete all-day events. `GoogleError` has a `kind` (`auth`, `missing`, `other`) and a message that is safe to show |
| `backend/src/standard/calendar-crypto.ts` | `parseKey`, `encryptToken` and `decryptToken` (AES-256-GCM) for the refresh token; `makeState` and `checkState` for the OAuth `state` (signed, tied to the user, valid for 10 minutes) |
| `backend/src/standard/calendar-sync-plan.ts` | `planSync(wanted, mapped)`: what to create, update and remove. `eventIdFor(calendarId, item, generation)`: the stable id of an item's event (study-log#782) |

The app keeps what differs: its routes, its tables, which items become events, and when a sync runs.

## Rules

- **Do not change what `eventIdFor` hashes, the format of a stored token, or the text signed in the state.** The ids are already in people's calendars and the tokens in databases. `scripts/test/backend-google-calendar.test.mjs` holds values made before the move and fails on a change.
- Without `scopes` the sign-in asks only for `calendar.app.created`: the calendars the app makes itself. An app that needs more names every scope it wants.
- Never log or return a token, the key, or Google's answer. The messages of `GoogleError` hold none of them.
- Tests pass a stand-in `fetch` or client. No test calls Google.

## Adopting it in an app

1. Turn on `features.googleCalendar` in `registry/projects.json`. The next sync PR delivers the files.
2. Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` and `CALENDAR_TOKEN_KEY` (32 random bytes, base64) to `.env.example`. Creating the OAuth client and the values is a user step.
3. Keep the encrypted refresh token and the calendar id in one table, and one row per event (`source`, `source_id`, `event_id`, date, title) in another. Save each event as soon as Google accepts it.
4. When `insertEvent` answers `false`, Google already has the id. If `eventExists` says the event is there, update it; if not, it was deleted, so try the next generation. study-log's `createEvent` in `backend/src/calendar-sync.ts` is the example.

## Not covered yet

Events are all-day only, and there is no free/busy read. home needs both (sirloinbh/home#32, [personal-assistant.md](personal-assistant.md#4-google-calendar)); add them here, not in the app.
