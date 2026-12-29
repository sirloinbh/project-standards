# Web Push (#1315)

The shared way for an app to remind the owner, for example a routine check-in, a meal log or a study session. It is a centrally managed pair of files, synced only to apps with `features.webPush` on (templates/web-push):

| File | What it does |
|---|---|
| `backend/src/standard/web-push.ts` | VAPID keys from the environment, the `push_subscriptions` table SQL, save, list and remove per user, `sendToUser` with a per-device deadline that deletes a gone subscription (404, 410), `isPushServiceUrl`, `removeAllSubscriptions`, and the routes `GET /api/push/config`, `PUT` and `DELETE /api/push/subscription`, `DELETE /api/push/subscriptions`, `POST /api/push/test` |
| `frontend/src/lib/web-push.ts` | `pushSupported`, `pushConfig`, `enablePush`, `disablePush`, `pushSubscribed`, `disablePushEverywhere`, `sendTestPush` for a settings screen |

The service worker already handles `push` and `notificationclick` (`sw.js`, [pwa.md](pwa.md)); its payload is `{ title, body, url }`, which `pushPayload` writes (the url stays on the app's origin).

## Adopting it in an app

1. Install the package in the app's backend (the dependency policy applies: `npm install --ignore-scripts --save-exact web-push`, approved by the owner on 2026-12-03; record the version in the app's own dependency list) and add `@types/web-push` if the app type checks it.
2. Put `PUSH_SUBSCRIPTIONS_SQL` into the app's next migration.
3. Put the three keys in the app's `.env.example`, tagged for SSM ([ADR-0014](adr/0014-app-secrets-ssm-paths.md)):

   ```
   # @desc VAPID public key (Web Push) ... @secret @used=backend,compose @ssm=/sirloinbh/shared/web-push-vapid-public-key
   VAPID_PUBLIC_KEY=
   # @desc VAPID private key (Web Push) ... @secret @used=backend,compose @ssm=/sirloinbh/shared/web-push-vapid-private-key
   VAPID_PRIVATE_KEY=
   VAPID_SUBJECT=mailto:owner@example.com
   ```

   The key pair is shared by every app (the browser ties a subscription to the key, and an app has its own origin and table, so sharing is safe). Creating and storing the pair is a user step: generate it once with `web-push generate-vapid-keys`.
4. In the backend (`import { sendNotification, setVapidDetails } from 'web-push'`; the package has no default export in ESM): `const vapid = vapidFromEnv(); const send = vapid ? createSender(vapid, { sendNotification, setVapidDetails }) : undefined;` then `registerPushRoutes(app, { db: pool, vapid, send })` under `/api` after the auth middleware.
5. A job names the user it sends to (today the owner, `OWNER_USER_ID`). Send from a job (pg-boss `schedule` with a cron and the `Asia/Seoul` time zone, [jobs.md](jobs.md)), not from `setInterval`: `await sendToUser(pool, ownerUserId, send, { title, body, url })`. A job must be safe to run twice ([ADR-0018](adr/0018-job-runner-pg-boss.md)): keep a "last sent" marker per day in `app_settings`.
6. In the frontend: a settings section with the `lib/web-push.ts` functions (enable, disable, "turn off on all devices", test button). `pushSubscribed` also sends an existing browser subscription to the server again, so call it when the screen loads, after `pushConfig` said `enabled`. `sendTestPush` returns `{ sent, removed, failed }`: show a failure when `sent` is 0. The file uses `requestJson` from `lib/api.ts`, so an ended session goes to the sign-in screen. On iOS the app must be on the home screen first.

## One user per subscription

- Every row has a `user_id` (primary key `user_id, endpoint`), with the row-level security of [user-data.md](user-data.md). Every query also names the user, because a database role that skips row-level security must still see only that user's rows.
- The routes take the user from `req.user.id` and answer 401 without one. The test route reaches only the caller's devices.
- Only the hosts of the browser push services are accepted (`PUSH_SERVICE_HOSTS`), and one user can subscribe at most 20 devices (`MAX_SUBSCRIPTIONS_PER_USER`). An app with its own subscription route uses `isPushServiceUrl` and the same cap.
- An app with `AUTH_MODE=open` in shared-auth must have this module and the migration first.

## Sign-out and lost devices

- "Sign out" in the account menu first unsubscribes this device and removes its row (`push-sign-out.ts`, synced with the sign-in screen). It waits at most 2 seconds, so an unreachable server never blocks the sign-out.
- For a lost or shared device, `DELETE /api/push/subscriptions` (`disablePushEverywhere()`) removes every device of the user from any signed-in device; `{ keepThisDevice: true }` keeps the current one.
- Not covered: a session that expires, or a sign-out on the account center at `auth.<domain>`, leaves the subscription. Use "turn off on all devices".

## Migrating an existing table (home, news-digest)

The apps that made the table before it had a user add one migration, in the same PR that takes the new module (the sync PR: add the commit there, because the new signatures do not type check against the old calls).

1. Set the owner's shared-auth user id on the database once, if the table has rows: `ALTER DATABASE <db> SET app.owner_id = '<user id>';` (a server step). Without it the migration stops and changes nothing.
2. The migration:

   ```sql
   ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS user_id text;
   UPDATE push_subscriptions SET user_id = nullif(current_setting('app.owner_id', true), '') WHERE user_id IS NULL;
   ALTER TABLE push_subscriptions ALTER COLUMN user_id SET NOT NULL;
   ALTER TABLE push_subscriptions DROP CONSTRAINT push_subscriptions_pkey;
   ALTER TABLE push_subscriptions ADD PRIMARY KEY (user_id, endpoint);
   ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
   ALTER TABLE push_subscriptions FORCE ROW LEVEL SECURITY;
   DROP POLICY IF EXISTS push_subscriptions_user_isolation ON push_subscriptions;
   CREATE POLICY push_subscriptions_user_isolation ON push_subscriptions
     USING (user_id = current_setting('app.user_id', true))
     WITH CHECK (user_id = current_setting('app.user_id', true));
   ```

3. Pass the owner's id (`OWNER_USER_ID`) to every job that sends, and replace `sendToAll(pool, ...)` with `sendToUser(pool, ownerUserId, ...)`. A job without the id sends nothing.

An app that already has `user_id` on the table (plan-routine) needs no migration, only step 3 and the user id argument of `listSubscriptions` and `removeSubscription`.

## Rules

- No notification text with free text a person wrote beyond what the screen already shows; the payload is cut to 100 and 300 characters.
- Keys never go in the repo, the logs or a PR; without the three variables push is off and the routes say so (`enabled: false`, 503).
- A failed send logs the error message, never the endpoint (it identifies the device).
