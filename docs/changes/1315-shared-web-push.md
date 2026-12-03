# #1315 Shared Web Push module

Part of #1301. Web Push becomes a shared, centrally managed module behind a new registry feature `webPush` (user approval 2026-12-03), following the jobs precedent (#556).

## Change

| File | Content |
|---|---|
| `templates/web-push/backend/src/standard/web-push.ts` | VAPID from env, `push_subscriptions` SQL, save/list/remove, `sendToAll` with a per-device deadline and gone-subscription cleanup, four `/api/push/*` routes. Types only; the app passes in the `web-push` package |
| `templates/web-push/frontend/src/lib/web-push.ts` | Browser side: support check, subscribe, unsubscribe, test |
| `registry/projects.schema.json`, `registry/projects.json` | New required feature `webPush` (false everywhere) |
| `sync.config.json` | `featureTemplates.webPush` |
| `scripts/test/backend-web-push.test.mjs`, `scaffold.test.mjs` | Central tests with fakes |
| `docs/web-push.md`, `docs/dependency-policy.md`, `docs/directory-rules.md` | Adoption steps and rules |

## Notes

- No app turns the feature on yet. Next: plan-routine (replaces its `reminder.ts` push code and keeps its `push_subscriptions` table), then workout-memo (web-push 3.6.7 to 4).
- User step: generate one VAPID key pair and store it in SSM `/sirloinbh/shared/web-push-vapid-public-key` and `-private-key`.
