# Web Push (#1315)

The shared way for an app to remind the owner, for example a routine check-in, a meal log or a study session. It is a centrally managed pair of files, synced only to apps with `features.webPush` on (templates/web-push):

| File | What it does |
|---|---|
| `backend/src/standard/web-push.ts` | VAPID keys from the environment, the `push_subscriptions` table SQL, save, list and remove, `sendToAll` with a per-device deadline that deletes a gone subscription (404, 410), and the routes `GET /api/push/config`, `PUT` and `DELETE /api/push/subscription`, `POST /api/push/test` |
| `frontend/src/lib/web-push.ts` | `pushSupported`, `pushConfig`, `enablePush`, `disablePush`, `pushSubscribed`, `sendTestPush` for a settings screen |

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
5. Send from a job (pg-boss `schedule` with a cron and the `Asia/Seoul` time zone, [jobs.md](jobs.md)), not from `setInterval`: `await sendToAll(pool, send, { title, body, url })`. A job must be safe to run twice ([ADR-0018](adr/0018-job-runner-pg-boss.md)): keep a "last sent" marker per day in `app_settings`.
6. In the frontend: a settings section with the `lib/web-push.ts` functions (enable, disable, test button). On iOS the app must be on the home screen first.

## Rules

- No notification text with free text a person wrote beyond what the screen already shows; the payload is cut to 100 and 300 characters.
- Keys never go in the repo, the logs or a PR; without the three variables push is off and the routes say so (`enabled: false`, 503).
- A failed send logs the error message, never the endpoint (it identifies the device).
