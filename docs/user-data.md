# Per-user data pattern (#1350)

Every app table gets a `user_id`, every query is scoped to the signed-in user, and Postgres row-level security (RLS) is a second guard when a query forgets the scope. The shared parts are one centrally managed file, synced only to apps with `features.userData` (templates/user-data). It builds on the multi-user sign-in (#1320) and the user scope epic (#1321); ADR-0015 records the decision.

| File | What it does |
|---|---|
| `backend/src/standard/user-data.ts` | `userDataSql(table, { owner })` (the migration recipe), `withUser(pool, userId, work)` (runs `work` in a transaction with `app.user_id` set), `userIdOf(req)`, `crossUserProblems(pool, case)` (the shared cross-user test), `exportUserBackup` and `restoreUserBackup` (the in-app backup and restore, below) |

## The rules

1. **Every row has an owner.** A table of user data has `user_id text NOT NULL`, indexed. It holds the id of the shared sign-in user (`req.user.id`).
2. **Every query is scoped twice.** The query itself says `WHERE user_id = $1` (or inserts the id), and RLS enforces the same. Neither replaces the other: the query rule keeps plans and errors clear, RLS stops a forgotten `WHERE`.
3. **The user is set per request, per transaction.** A route runs its queries in `withUser(pool, userIdOf(req), ...)`, which does `set_config('app.user_id', ..., true)`. The setting lasts for that transaction only, so a pooled connection never carries a user into the next request. A query outside `withUser` sees no rows.
4. **The app role skips nothing.** The app connects as a role that is not a superuser and does not own the tables (the migration also uses `FORCE ROW LEVEL SECURITY`, which covers the owner). Migrations and jobs that need every row run as the owner role, on purpose.
5. **A shared table stays shared.** Reference data that is the same for everyone (a security list, exchange rates) has no `user_id` and no policy. A table that has a `user_id` and stays without a policy on purpose is named with its reason in the project's `rlsExceptions` in `registry/projects.json`; the compliance report then does not count it as a gap.

## Migration recipe

`userDataSql('entries', { owner })` returns the statements, in order. Put them in the app's next migration (safe to run twice):

1. `ADD COLUMN IF NOT EXISTS user_id text`
2. `UPDATE ... SET user_id = <owner> WHERE user_id IS NULL`: the existing rows belong to the one user that exists today. `owner` is that user's id in the shared sign-in service.
3. `ALTER COLUMN user_id SET NOT NULL`
4. `CREATE INDEX IF NOT EXISTS <table>_user_id_idx`
5. `ENABLE` and `FORCE ROW LEVEL SECURITY`, and one policy `<table>_user_isolation` with `USING` and `WITH CHECK` on `user_id = current_setting('app.user_id', true)`. With the setting unset, `current_setting` gives NULL and no row matches.

Unique constraints and foreign keys that mean "one per person" must include `user_id` (for example `UNIQUE (user_id, name)`). Do that in the same migration; the recipe does not guess it.

## The cross-user test

Each app adds one test against its test Postgres (the CI one), as a role without superuser rights:

```ts
import assert from 'node:assert/strict';
import { crossUserProblems } from '../src/standard/user-data.js';

test('one user cannot reach another user\'s entries', async () => {
  const problems = await crossUserProblems(pool, {
    table: 'entries',
    userA: 'user-a',
    userB: 'user-b',
    insert: async (db, userId) =>
      (await db.query('INSERT INTO entries (user_id, name) VALUES ($1, $2) RETURNING id', [userId, 'x'])).rows[0]?.id,
  });
  assert.deepEqual(problems, []);
});
```

It checks that user B cannot read, update or delete user A's row, cannot insert a row for user A, that user A still reads their own row, and that a request with no user sees nothing. Add one case per table of user data. The central test `scripts/test/backend-user-data.test.mjs` runs the same check against a fake pool that follows the policy.

## Adopting it in an app

1. Wait for the shared sign-in (#1320) to set `req.user`; turn `features.userData` on for the app in `registry/projects.json`. The next sync PR delivers the file. It imports only types, so no package is added.
2. Create the app's login role without superuser and without table ownership; grant it the table rights, and `USAGE, SELECT, UPDATE` on the id sequences (a restore moves them on).
3. Add the migration (above), then move the routes to `withUser`, one table at a time, with the cross-user test for that table.
4. The in-app backup and restore use `exportUserBackup` and `restoreUserBackup` (below). The deploy scripts' whole-database dump (`backup.sh`) still runs as the owner role and sees every row, on purpose.

## In-app backup and restore (#1631)

An app's `/api/backup` routes call two functions with the app's table list, parents before children:

```ts
const TABLES = ['categories', 'transactions'] as const;
router.get('/backup', async (req, res) => res.json(await exportUserBackup(pool, userIdOf(req), TABLES)));
router.post('/restore', async (req, res) =>
  res.json(await restoreUserBackup(pool, userIdOf(req), TABLES, req.body, { mode: 'empty' })));
```

- The file is `{ "version": 1, "tables": { "<table>": [rows] } }`. A restore refuses any other version.
- The export runs in `withUser` and also says `WHERE user_id = $1`: it holds only the signed-in user's rows. All tables come from one snapshot. PostgreSQL writes the values as JSON, so dates and times stay exact; `bigint` and `numeric` are text.
- The restore runs in one transaction as the signed-in user and rewrites every `user_id` in the file to that user, so a file from someone else lands in the restorer's own account. `mode: 'empty'` (default) refuses when the user already has rows; `mode: 'replace'` deletes only that user's rows first (children before parents). It rejects tables it was not given and columns the table does not have.
- `mode: 'replace'` refuses a file that lacks one of the tables, before it deletes anything. `mode: 'empty'` takes such a file (an older backup may lack a newer table) and reports 0 rows for it.
- Ids are kept, also for `GENERATED ALWAYS AS IDENTITY` columns, and the id counter then moves past the highest restored id. It never moves back: row-level security hides the other users' higher ids. An id in the upper half of the counter's range is refused, because it would use up the ids of every user.
- The restore locks its tables against other writes until it ends.
- A table with a generated id that other tables point to needs the app's own mapping if ids can collide with another user's rows; keep the ids from the file only when the key is unique per user.
- Each app adds the two-user test: B's export has none of A's rows, and B's restore leaves A's rows alone (the central test `backend-user-data.test.mjs` shows the shape; it runs the helper on a real PostgreSQL).
