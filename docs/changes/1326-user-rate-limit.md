# #1326 Per-user request limit in auth-client

The shared-auth part (sign-up limits) is sirloinbh/shared-auth#115.

| File | Change |
|---|---|
| `packages/auth-client/` | `userLimit` and `onLimit` options (unreleased 1.2.0): 429 `rate_limited` with `Retry-After` per user, once-per-window callback |
| `templates/app/backend/src/standard/auth.ts.tmpl` | Sets 600 requests per user per minute and logs `user_rate_limited` |
| `scripts/test/auth-client.test.mjs` | Tests |

## App parts (comment on #1326)

- Body and upload size limits per app are each app's own work (JSON body limit in `app.ts`, upload size where an app takes files); the managed standard has no upload route to limit.
- Alerts: `onLimit` is the hook; sending the event to shared-security is in #1606.
