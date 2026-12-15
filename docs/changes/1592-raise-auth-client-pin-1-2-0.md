# #1592 Raise the auth-client pin to 1.2.0

## Why

`@sirloinbh/auth-client` 1.2.0 is published (tag `auth-client/v1.2.0`, publish run 49614616766). It adds the per-app mode (`app`, `owner_only`, #1592), the consent states and `consentUrl` (#1593) and the per-user request limit (#1326). The synced `auth.ts` and `sign-in.tsx` already import them, so every sync PR failed `tsc` while the pin was 1.1.1. After a package release the agent raises the version in `versions.json`.

## Changes

| File | Change |
|---|---|
| `versions.json` | `@sirloinbh/auth-client` 1.1.1 → 1.2.0 |
| `docs/versions.md` | Regenerated |
| `scaffold/app/backend/test/sign-in.test.ts` | `/api/me` expects the account fields auth-client 1.2.0 fills in (role, plan, consentVersion, locale, timeZone); the scaffold test failed on the old shape |
| `scaffold/app/backend/src/openapi.ts`, `scaffold/app/docs/openapi.json.tmpl` | The `Me` response schema lists the same fields (the scaffold test checks the answer against it) |

## Notes

Each app's sync PR needs its lockfile aligned (`npm install --ignore-scripts`) before CI passes.
