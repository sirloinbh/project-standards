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

1. Put `FEEDBACK_SQL` into the app's next migration.
2. In the backend, under the guarded `/api` router: `registerFeedbackRoutes(app, { db: pool })`.
3. Add the three routes to `docs/api.md` and the OpenAPI operation table, or the contract tests fail.
4. Show a feedback form (a button that opens a small dialog with a category and a text box) that calls `sendFeedback`, and call `trackAction` after the key actions of the app. The design-system kit has this button as `FeedbackButton` (design-system 1.7.0): pass `sendFeedback` as `onSend`.
5. Set `"feedback": true` in the app's `features` in `registry/projects.json`.

## Not done yet, and why

- Daily active users per app: with one owner the number is always 0 or 1. It needs the user id of #1320 (multi-user sign-in), hashed with a per-day secret so that the same person cannot be followed across days; add it when #1320 exists.
- Filing a GitHub issue from a feedback message: it needs a token on the server. The owner's list (`GET /api/feedback`) comes first.
- When the app has users other than the owner, guard `GET /api/feedback` for the owner or an admin role.

The tests are `scripts/test/feedback.test.mjs` and `scripts/test/deploy-report.test.mjs`.
