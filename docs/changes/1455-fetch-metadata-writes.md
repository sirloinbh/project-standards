# #1455 Refuse cross-origin browser writes in the managed auth middleware

## Why

The session cookie is valid on every subdomain, and a sibling subdomain is same-site, so `SameSite=Lax` does not stop it from sending a write. A write was blocked only because the apps read JSON and send no CORS headers (ASVS V4, #1408).

## Changes

| File | Change |
|---|---|
| `templates/app/backend/src/standard/auth.ts` | `isCrossSiteWrite(method, secFetchSite)`; `sharedAuth()` returns a middleware that answers 403 `{ error }` to a write with another `Sec-Fetch-Site` before it asks for a session |
| `scripts/test/backend-auth.test.mjs`, `scaffold/app/backend/test/sign-in.test.ts` | Unit and app-level tests |
| `docs/security/asvs-level-1.md` | The CSRF row passes |

## What is allowed

The check applies to POST, PUT, PATCH and DELETE, and only when the request has a `Sec-Fetch-Site` header (all current browsers send it and a page cannot change it).

| Request | Result |
|---|---|
| `Sec-Fetch-Site: same-origin` (the app's own screens, also through the Vite dev proxy) | allowed |
| `Sec-Fetch-Site: none` (the user typed the address) | allowed |
| `same-site` (a sibling subdomain) or `cross-site` or any other value | 403 `{ error: "Requests that change data must come from this app" }` |
| No `Sec-Fetch-Site` (the AI service and other server-to-server calls, curl, the e2e request client, old clients) | allowed; the session check still applies |
| GET, HEAD, OPTIONS | not judged |

`Origin` is not used: it is also absent from some same-origin requests, and `Sec-Fetch-Site` already tells same-origin from same-site.

## Verification

- `npm run check`.
- In a workout-memo clone: typecheck and lint pass with the new file. A real Chrome (Playwright) against the real API with a fake sign-in service: a write from a page on the API's own origin got through the check (400 from validation), a no-cors write with the session cookie from a page on another origin on the same host got 403, and a Node `fetch` without browser headers got through (400). e2e itself runs with the sign-in off (`AUTH_DISABLED`), so it never reaches this check.
