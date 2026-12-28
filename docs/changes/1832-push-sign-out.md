# Web Push stops at sign-out, and can be turned off on all devices (#1832)

| File | Change |
|---|---|
| `templates/ui/frontend/src/push-sign-out.ts` (new), `sign-in.tsx` | "Sign out" unsubscribes this device and removes its row first, waiting at most 2 seconds |
| `templates/web-push/backend/src/standard/web-push.ts` | `removeAllSubscriptions` and `DELETE /api/push/subscriptions` |
| `templates/web-push/frontend/src/lib/web-push.ts` | `disablePushEverywhere()` |
| `docs/web-push.md`, `scripts/test/backend-web-push.test.mjs` | Behaviour and tests |

Every app with the sign-in screen gets the new file; an app without Web Push has no subscription and sends nothing. The button for "all devices" is each app's own screen.
