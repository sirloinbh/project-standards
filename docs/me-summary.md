# Per-app summary for the account center: `GET /api/me/summary` (#1600)

The account center shows "my apps" without reading app content (ADR-0033 section 2). Every app answers one standard call with counts and the last activity of the signed-in user's data. The shared part is one centrally managed file, synced only to apps with `features.meSummary` (templates/me-summary). It needs `features.userData`: every counted table has a `user_id` ([user-data.md](user-data.md)).

| File | What it does |
|---|---|
| `backend/src/standard/me-summary.ts` | `registerMeSummary(app, options)` (mounts both routes), `meSummaryHandlers(options)` (`mine`, `forUser`), `readSummary(pool, app, tables, userId)`, `checkTables`, the `MeSummary` contract type |

## The answer

```json
{
  "app": "study-log",
  "generatedAt": "2026-12-15T00:00:00.000Z",
  "total": 120,
  "lastActivityAt": "2026-12-14T09:30:00.000Z",
  "tables": [
    { "table": "textbooks", "count": 4, "lastActivityAt": "2026-12-10T00:00:00.000Z" },
    { "table": "exercise_attempts", "count": 116, "lastActivityAt": null }
  ]
}
```

Only numbers and times, never a title, a note or a row. `lastActivityAt` of a table is `null` when the app named no activity column for it. The response is `cache-control: private, no-store`.

## One config line per app

```ts
registerMeSummary(app, {
  app: 'study-log',
  pool,
  tables: [['textbooks', 'updated_at'], ['study_logs', 'updated_at'], ['exercise_attempts']],
  serviceToken: process.env.ME_SUMMARY_TOKEN,
});
```

Each entry is `[table, activityColumn?]`. Names are checked once at startup: plain lowercase identifiers only (they go into SQL), each table once. List the tables that say what the user has done (their records), not logs, caches or shared tables. The queries run in one read-only transaction with `app.user_id` set (row-level security) and also say `WHERE user_id = $1`.

## The two routes

| Route | Who calls it | Check |
|---|---|---|
| `GET /api/me/summary` | the signed-in user's own browser, after the shared sign-in | `req.user`; 401 without it |
| `GET /internal/users/:userId/summary` | shared-auth, over the private Docker network | `Authorization: Bearer <ME_SUMMARY_TOKEN>`, compared in constant time; 401 otherwise; 400 for a user id with odd characters |

The service route sits outside `/api`, so the proxy never forwards it (like `/internal/tools`). It is registered only when `serviceToken` is set: without a token the route does not exist. The token is one random value per app kept in the server `.env` (from SSM) and in shared-auth's config; creating and distributing it is a user step. Rotate it by changing both.

## Adopting it in an app

1. Turn on `features.userData` first (the app's tables have `user_id` and row-level security), then `features.meSummary` in `registry/projects.json`. The next sync PR delivers the file.
2. Add the `registerMeSummary` call after the sign-in middleware and list the counted tables.
3. Test it with two users: each sees only their own counts, and the route answers 401 without a session.
4. Set `ME_SUMMARY_TOKEN` when shared-auth is ready to call it (#1601 "my apps").
