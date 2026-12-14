# #1592 Per-app auth mode

ADR-0033 section 1.

| File | Change |
|---|---|
| `registry/projects.schema.json`, `registry/projects.json` | Optional `auth.mode` (`open` default, `owner-only`); workout-memo and health-log are `owner-only` (single-key edits) |
| `packages/auth-client/` | New option `app` sent as `X-Sirloinbh-App`; a 403 from the auth service becomes `403 {"error":"owner_only"}` (in the unreleased 1.2.0) |
| `templates/app/backend/src/standard/auth.ts.tmpl` | Was `auth.ts`; renders `{{project.name}}` as `APP_NAME` and passes it to the middleware. Delivered path is unchanged (`backend/src/standard/auth.ts`) |
| `scripts/test/` | auth-client test; the two tests that read the template read the `.tmpl` |

shared-auth side: sirloinbh/shared-auth (app mode list, 403 for a non-owner, 403 page at sign-in).

## Rollout order

1. Push the tag `auth-client/v1.2.0` (user step); raise `versions.json`.
2. Sync PRs reach the apps (the new `auth.ts` needs `@sirloinbh/auth-client` 1.2.0, so each sync PR needs its lockfile aligned).
3. Only after every app sends its name, set `AUTH_MODE=open` in shared-auth. Until then keep it `owner-only`.
