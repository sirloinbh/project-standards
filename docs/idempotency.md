# Idempotency-Key for create routes (#1466)

A double tap on Save, a retry after a lost answer, or a write replayed from an offline queue must not add a second record. The shared way is the `Idempotency-Key` request header and one middleware, a centrally managed file synced only to apps with `features.idempotency` (templates/idempotency). It is the prerequisite the offline research names ([research/offline-input.md](research/offline-input.md), #1317).

| File | What it does |
|---|---|
| `backend/src/standard/idempotency.ts` | `IDEMPOTENCY_SQL` (the `idempotency_keys` table), `idempotent(db, options)` (the middleware), `purgeExpiredKeys(db)`, `schedulePurge(db)` |

## How it behaves

- The client makes one `crypto.randomUUID()` when the person presses Save and sends it as `Idempotency-Key` on every try of that save. A new Save is a new key.
- A key is 8 to 128 characters of letters, digits and `. _ : -`; anything else is 400.
- The key counts for one **user, method, route path and key** (the query string is ignored), so the same key on another route or from another user is a different key.
- The first request runs. A **2xx** answer is stored (status and JSON body) before it is sent. A repeat gets that answer again with the header `Idempotent-Replay: true`, and the handler does not run.
- The same key with a different body is refused with **422**. A repeat while the first request still runs is refused with **409** and `Retry-After: 1`.
- An answer that is not 2xx is **not kept**: the key is given back, so the client can fix the request and send it again with the same key.
- A connection that closes early **keeps the key claimed**, because the handler still runs and may save its record. A retry gets 409 until the handler answers, and then the stored answer.
- An answer that could not be stored is logged (`idempotency_keys store failed`) and the claim stays open.
- A claim that never got an answer (a crashed process, or a handler that never answers) can be claimed again after 60 seconds.
- Answers are kept one day (`ttlSeconds`). Expired rows are replaced when their key comes back, and `purgeExpiredKeys` deletes the rest. An app must schedule it (step 5), or the table grows without end.
- Without the header the route behaves as before, unless the app passes `required: true`. Only `POST` is guarded by default (`methods`); a `PUT` or `DELETE` by id is idempotent already.

## Adopting it in an app

1. Turn `features.idempotency` on for the app in `registry/projects.json`; the next sync PR delivers the file. It imports only types and `node:crypto`, so no package is added.
2. Put `IDEMPOTENCY_SQL` into the app's next migration (it is safe to run twice).
3. Add the middleware to each create route, after `express.json()` and the shared sign-in (so `req.user` is set) and before the handler:

   ```ts
   import { idempotent } from './standard/idempotency.js';

   router.post('/entries', idempotent(pool), createEntry);
   ```

4. In the frontend, make the key once per Save and pass it through `useApiMutation`'s `headers` (#979): keep it in a ref that is renewed after a success, so a retry reuses it.

   ```ts
   const key = useRef(crypto.randomUUID());
   save.mutate(input, { headers: { 'Idempotency-Key': key.current }, onSuccess: () => { key.current = crypto.randomUUID(); } });
   ```

5. Call `schedulePurge(pool)` once from `server.ts` after the pool exists. It deletes expired keys at start and every 6 hours, and its timer never keeps the process alive. It is required: without it `idempotency_keys` only grows. Describe the `Idempotency-Key` header in the route's OpenAPI entry (`headers` in `standard/openapi.ts`).
6. If the app has a backup or export that lists every table (money-ledger's `excludedTables` in `backend/src/backup.ts`), add `idempotency_keys` to the tables it leaves out: the rows are short-lived stored answers, and the backup's "table not in the rules" check fails until they are listed.

The central tests (`scripts/test/backend-idempotency.test.mjs`) run the file against a fake pool and fake Express objects; the SQL was also run against PostgreSQL 17 once. An adopting app should test one create route end to end: the same key twice gives one row and the same answer.
