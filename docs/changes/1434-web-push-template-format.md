# #1434 The Web Push template files are Prettier-formatted

## Why

Apps that turn `webPush` on receive `frontend/src/lib/web-push.ts` and `backend/src/standard/web-push.ts` as managed files. Neither was in Prettier shape, so the sync PRs (news-digest#58, plan-routine#421, cert-manager) failed `ci / verify` at `prettier --check`.

## Changes

| File | Change |
|---|---|
| `templates/web-push/frontend/src/lib/web-push.ts` | Formatted with the apps' Prettier config |
| `templates/web-push/backend/src/standard/web-push.ts` | Same |

Formatting only; no behavior change.

## Tests

`npm run check` result is in the PR. The sync PRs are the real test: they must pass `ci / verify` after the next sync.
