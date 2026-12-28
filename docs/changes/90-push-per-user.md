# Scope Web Push subscriptions to the signed-in user (sirloinbh/shared-security#90)

## What changed

| File | Content |
|---|---|
| `templates/web-push/backend/src/standard/web-push.ts` | `push_subscriptions` has `user_id`, key `(user_id, endpoint)` and row-level security. Save, list and remove take the user. `sendToAll` is now `sendToUser`. The routes use `req.user.id`. Only known push service hosts are stored, at most 20 per user |
| `scripts/test/backend-web-push.test.mjs` | Two-user tests, host list, cap |
| `docs/web-push.md`, `docs/research/opening-to-users.md` | Rules, migration recipe, precondition of `AUTH_MODE=open` |

## Downstream

The file reaches the apps with `features.webPush`: plan-routine, news-digest and home. Their sync PRs do not type check until each adopts the new signatures (home and news-digest also need the migration). That is on purpose: a green CI without the migration would fail at run time.

## Checks

- `node --test scripts/test/backend-web-push.test.mjs`
- `npm run check`
