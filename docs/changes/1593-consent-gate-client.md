# #1593 Consent gate in auth-client and the sign-in screen

ADR-0033 section 1. The shared-auth side is sirloinbh/shared-auth#105.

| File | Change |
|---|---|
| `packages/auth-client/` | The 403 keeps its reason; `fetchUser`/`useUser` report `consent-required` and `owner-only`; `consentUrl` (in the unreleased 1.2.0) |
| `templates/ui/frontend/src/sign-in.tsx` | `Gate` sends `consent-required` to the consent page and shows a private-app message for `owner-only` |
| `scripts/test/auth-client.test.mjs` | Test for the reasons and the new statuses |

Rollout is the one of #1592: tag `auth-client/v1.2.0`, raise `versions.json`, sync PRs, then `AUTH_MODE=open`.
