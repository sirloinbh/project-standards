# Recording without a connection and syncing later (#1317)

- Status: recommendation, waiting for the owner's pick before implementation cards are registered under #1301.
- Date: 2026-12-03
- Builds on: [PWA rules](../pwa.md), [ADR-0018](../adr/0018-job-runner-pg-boss.md) (jobs must be safe to run twice), the Web Push work (#1315)

## The problem

`sw.js` never touches `/api/` and answers a page request without a connection with `offline.html`. A set logged in a gym basement or a meal noted on a plane is lost: the form posts, the request fails, and the person types it again later.

## What exists today

| Piece | State |
|---|---|
| Service worker | Pages network-only with the offline notice; `/assets/` not touched since #1802 (the browser cache keeps them); `/api/` and every non-GET request are not touched ([`sw.js`](../../templates/app/frontend/public/sw.js.tmpl)) |
| Client writes | `useApiMutation` ([`query.ts`](../../templates/query/frontend/src/lib/query.ts)) sends a write with optional `headers` (#979) |
| Idempotency keys on create routes | Read by 2 routes in 2 apps: workout-memo's workout save and health-log's meal add. The other create routes (about 46 in money-ledger, 14 in cert-manager, 15 in plan-routine, plus study-log, life-journal and dev-career-portfolio) have none; plan-routine#405 is open for it |
| Client-side queue | None |

## Options

| | A. Do nothing | B. Background Sync in the service worker | C. An outbox in the app (IndexedDB) |
|---|---|---|---|
| What happens offline | The write fails; the form keeps its draft | The service worker would need to intercept `/api/` writes and store them; it replays when the browser says it is online | The app stores the write in IndexedDB at once, shows it as "waiting", and sends it when `online` fires or the app opens |
| Browser support | All | Chromium only; Safari and Firefox do not implement Background Sync, so an iPhone PWA never replays | All browsers that run the PWA (IndexedDB and the `online` event) |
| Replay while the app is closed | No | Yes (Chromium) | No: it replays at the next open or return to a connection |
| Where the code lives | Nothing | The shared `sw.js` (managed file) | A shared module in the query layer plus a small UI hint |
| Duplicate risk | None | High unless every create route has an idempotency key | Same, so the key is required |
| Cost | 0 | Medium; the worker must know each route, auth and body shape, and signed-in sessions can expire before the replay | Medium; one shared module, then one adoption card per app |
| Offline reads | Still blocked | Still blocked | Still blocked (separate concern) |

## Idempotency is the prerequisite for B and C

A replay can arrive twice: the first request may have reached the server before the connection dropped. Today only two routes can detect that. Without a key, an outbox turns a lost record into a duplicate record.

Proposal for the key (not decided here):

- The client creates a `crypto.randomUUID()` when the person presses Save and keeps it with the queued write.
- The server stores `(user, key, route)` with the response for a day and returns the stored response for a repeat. Doing this in the shared backend module (`templates/app/backend/src/standard/`) covers every create route at once instead of one route at a time.
- The routes that are already naturally idempotent (`PUT` by id) need no key.

## Recommendation

1. **Choose C, the in-app outbox, and not B.** Background Sync does not exist on iOS, the phone the owner is most likely to use, and a worker that replays writes must know every route. An outbox in the query layer is one module and works wherever the PWA runs.
2. **Do the server key first.** A shared `Idempotency-Key` middleware for create routes in the app template, adopted per app. This also fixes the double-tap duplicates that plan-routine#405 describes, so it is useful even if the outbox is never built.
3. **Start with the two apps where offline matters most:** workout-memo (the gym) and health-log (meals). Add other apps only when the owner asks.
4. **Scope the outbox to creates.** Edits and deletes of something that may have changed on another device need conflict rules and stay online-only.
5. **Show the state.** A queued write appears in the list as "Waiting to send" and the app shows a count; a write the server rejects stays visible with the reason, not silently dropped.
6. **Sessions.** If the shared sign-in has expired when the replay runs, keep the queue, ask the person to sign in, then send.

Cost estimate: the server key about 2 cards (template middleware, one adoption card per app), the outbox about 2 cards (shared module, then per app), plus workout-memo and health-log adoption. Roughly a week of lane work, no new infrastructure and no new package.

## What this does not decide

- Offline reading of the last loaded screen (a cache of `GET /api/` responses). It is a separate, riskier choice because the service worker rule "pages are never stale" would need to change.
- Whether the owner wants offline recording at all, given that the apps are mostly used with mobile data once #1310 opens them to every network. If #1310 is done and the cases are rare (a lift in a basement), option A plus a kept draft may be enough; the draft keeping is a one-line check per form, and `useDraft` (design-system#79) already provides it.

## Decision needed

Owner: do you want offline recording? If yes, register the cards in the Recommendation (server key first); if no, close with "A" and keep drafts.
