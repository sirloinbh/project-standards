# 1833. The browser push subscription and the server row stay together

## What changed

`templates/web-push/frontend/src/lib/web-push.ts`:

- `enablePush` removes a subscription it just made when the server does not store it. A subscription that was there before stays.
- `pushSubscribed` sends an existing browser subscription to the server again. The request changes nothing when the row exists, and brings it back after a 410 or a database restore. It answers `false` when the server refuses the device (400, too many devices).
- `sendTestPush` returns `{ sent, removed, failed }`.
- All calls go through `requestJson` of `lib/api.ts`. A 401 reaches the sign-in gate and an error carries the server's text. The card expected to wait for a new design-system helper (design-system#387), but `requestJson` already reports a 401, so there is nothing to wait for.

## Decisions

- The repeat is inside `pushSubscribed` and not in a new function, so home and news-digest get it without a change: both call it when their screen loads.
- home already reads the counts itself. news-digest got a card: sirloinbh/news-digest/issues/172. plan-routine and workout-memo do not use this client on a screen.

## Verification

- `scripts/test/frontend-web-push.test.mjs` (new) runs the file with a fake browser and the kit's real `lib/api.ts`.
- Not checked: a real browser and push service.
