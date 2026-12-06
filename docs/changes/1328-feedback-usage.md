# #1328 In-app feedback and privacy-friendly usage counts

## Why

With real users there is no way to hear from them or to see what is used; only sign-in counts are reported (#1089). The user approved the owner-useful groundwork of #1302 before multi-user sign-in (#1320) exists.

## Changes

| File | Change |
|---|---|
| `templates/feedback/backend/src/standard/feedback.ts` | `FEEDBACK_SQL` (`feedback` and `usage_counts` tables, no user, session, IP or agent column), `POST /api/feedback`, `GET /api/feedback`, `POST /api/usage`, size and rate limits, 90-day retention |
| `templates/feedback/frontend/src/lib/feedback.ts` | `sendFeedback` and `trackAction` |
| `templates/deploy/deploy/report.sh.tmpl` | The sent report adds the new feedback count (24 h) and the usage counts of yesterday and today (top 10); `report.sh usage` prints them; nothing when the tables are missing or empty |
| `sync.config.json`, `registry/projects.schema.json` | `featureTemplates.feedback` and the optional `features.feedback` (off when missing) |
| `docs/feedback.md` | What is collected, how an app adopts it, what is not done yet |
| `scripts/test/feedback.test.mjs`, `scripts/test/deploy-report*.mjs` | Tests for the validation, the routes, the browser helpers and the report |

## Same pattern as Web Vitals (#1344)

The same shape: a managed file pair per feature flag, the tables in the app's own migration, the numbers in the daily server report. No app has the flag on yet; the first pilot is an app PR.

## Not done

- A shared feedback button for the design-system kit (lane-5 owns the kit): until then an app writes its own small form on `sendFeedback`.
- Daily active users per app: needs the user id of #1320 (docs/feedback.md says how).
- A GitHub issue from a message, and the "owner's list" screen in an app (the API exists).
