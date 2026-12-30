# In-app feedback and usage counts (#1328)

Users can send feedback from an app, and the owner sees what is used without a third-party tracker. Both live in the app's own database and the daily server report.

## What is collected

| Data | Stored | Not stored |
|---|---|---|
| Feedback | category (`bug`, `idea`, `other`), the message (1 to 2000 characters), the page path, the time | user, session, IP address, user agent |
| Usage | per day (Asia/Seoul) and action name, a counter | who did it, when within the day, the page |

The path loses its query and fragment (they can hold personal text) and numbers become `:id`. An action name is lower-case letters, digits and hyphens, at most 40, so it cannot carry text. The endpoints refuse a body over 8 KiB, keep at most 20 feedback messages an hour and 120 usage counts a minute per process, and keep at most 100 different action names a day. Rows are deleted after 90 days. A feedback message is text the person chose to send; it is the one place free text is stored, and it is shown only to the owner.

## What the sync delivers

For an app with `features.feedback` in the registry (templates/feedback):

| File | What it does |
|---|---|
| `backend/src/standard/feedback.ts` | `FEEDBACK_SQL` (the `feedback` and `usage_counts` tables), `registerFeedbackRoutes`: `POST /api/feedback` (201 `{ id }`), `GET /api/feedback` (the newest 100, for the owner's list), `POST /api/usage` (204) |
| `frontend/src/lib/feedback.ts` | `sendFeedback({ category, message })` for a form, `trackAction('save-workout')` for a key action (never throws, never waits) |

The daily server report (`deploy/report.sh`, ADR-0021) adds, when there is something to say:

```
feedback (24h): 3 new
usage (2 days): save-workout 12, add-meal 4
```

`bash deploy/report.sh usage` prints the same by hand. The report shows only counts and action names: never a message.

## Adopting it in an app

1. Put `FEEDBACK_SQL` (and `ACTIVE_USERS_SQL` for active users) into the app's next migration.
2. In the backend, under the guarded `/api` router: `registerFeedbackRoutes(app, { db: pool })`.
3. Add the three routes to `docs/api.md` and the OpenAPI operation table (`...feedbackOperations` from `standard/feedback-operations.ts`), or the contract tests fail.
4. Show a feedback form (a button that opens a small dialog with a category and a text box) that calls `sendFeedback`, and call `trackAction` after the key actions of the app. The design-system kit has this button as `FeedbackButton` (design-system 1.7.0): pass `sendFeedback` as `onSend`.
5. Set `"feedback": true` in the app's `features` in `registry/projects.json`.

## Owner-only list and active users (multi-user apps)

- `GET /api/feedback` answers 403 to a signed-in user whose `role` is not `owner`. A request without `req.user` (an owner-only app) works as before.
- Daily active users: run `ACTIVE_USERS_SQL` in the app's next migration and register with `registerFeedbackRoutes(app, { db: pool, activeUsers: true })`. `POST /api/usage` then also stores, once per user and day, `hmac(secret, userId)` cut to 32 hex characters in `usage_users`. The secret lives in `usage_day_secret` for the current day only (Asia/Seoul); an earlier day's secret is deleted on the next call, so a stored hash cannot be matched to a user afterwards and the same person cannot be followed across days. The user id is never stored. Rows are deleted after 90 days.
- The daily report adds `active users (2 days): 2026-12-16 3, 2026-12-17 1` when the table has rows.

## Not done yet, and why

- Filing a GitHub issue from a feedback message: it needs a token on the server (a user step). The owner's list (`GET /api/feedback`) covers the need until then.

The tests are `scripts/test/feedback.test.mjs` and `scripts/test/deploy-report.test.mjs`.
