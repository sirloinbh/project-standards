# #1594 Role, plan and consent version in the session and auth-client

ADR-0033 section 1.

| File | Change |
|---|---|
| `packages/auth-client/index.mjs`, `index.d.ts` | `req.user` and `User` gain `role` (`owner` or `user`), `plan` and `consentVersion`; new `requireRole(...roles)` middleware (401 without a user, 403 for another role) |
| `packages/auth-client/package.json`, `CHANGELOG.md`, `README.md` | Version 1.2.0 and docs |
| `scripts/test/auth-client.test.mjs` | Tests for the three fields, their fallbacks, and `requireRole` |

shared-auth side: sirloinbh/shared-auth#97 (role) and #99 (plan, consentVersion).

## Notes

- A field the auth service does not send falls back to `user`, `free` and `null`, so an older shared-auth never grants more than a plain user.
- Release is a user step: push the tag `auth-client/v1.2.0`. After the publish the agent raises `@sirloinbh/auth-client` in `versions.json` (not done here, so apps keep 1.1.1 until then).
