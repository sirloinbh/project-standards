# The security baseline reads the apps' real forms (#1813)

| File | Change |
|---|---|
| `scripts/lib/security-baseline.mjs` | Table loops (`FOREACH ... EXECUTE format('ALTER TABLE %I ...')`) are written out before the row-level security check. `/api/health` is not counted as a route before the sign-in, a router mounted with `app.use('/api/...')` is. The apps' two-user database test counts as the cross-user test |
| `scripts/test/security-baseline.test.mjs` | Cases copied from app migrations, `app.ts` files and tests |

Text matching still has limits: a table list built at run time is not expanded, and a table that never gets a `user_id` is not seen as user data.
