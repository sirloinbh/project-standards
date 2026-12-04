# #1408 Sign-in, session and CSRF rows of the ASVS checklist

## Why

The threat model (#1347) could not verify sign-in throttling, the session cookie flags and CSRF protection from this repository.

## What was read

`sirloinbh/shared-auth` (`backend/src/auth.ts`, `app.ts`, `session-cookie.ts`) and the Better Auth 1.7.15 package source (cookie defaults and the Origin check).

## Results

| Item | Result |
|---|---|
| Sign-in throttling | Pass: 10 per minute per IP on sign-in, link, callback and passkey paths, 100 per minute otherwise (in memory, keyed on nginx's `X-Real-IP`) |
| Cookie `Secure`, `HttpOnly`, `SameSite` | Pass: `Secure` in production, `HttpOnly` and `SameSite=Lax` are Better Auth's defaults (not pinned in the repo: shared-auth#88) |
| Session expiry and logout | Pass: 30 days, daily refresh, sign-out, revoke of other sessions, allow-list removal deletes sessions |
| CSRF on the sign-in service | Pass: Better Auth checks `Origin` on cookie requests; the revoke route checks it too |
| CSRF on the app APIs | Partly: `SameSite=Lax` plus JSON-only bodies and no CORS block cross-site writes, but a same-site sibling subdomain is not stopped by an explicit check (#1455) |

## Changes

`docs/security/asvs-level-1.md` (rows and summary: 28 pass, 1 gap, 1 not verified, 2 n/a). Also records #1409 (lint) for the two V5 rows.

## Tests

`npm run check`.
