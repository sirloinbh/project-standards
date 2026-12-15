# Security events from the apps (#1606)

Abuse of one app must be visible in one place. An app counts its 401, 403 and 429 answers and sends them to `shared-security` ([ADR-0033](adr/0033-multi-user-accounts-security-admin-billing.md) section 3). The contract of the intake is `docs/sending-events.md` in `sirloinbh/shared-security`; the proxy's part (blocked hosts, oversized bodies) is its own timer there.

The shared part is one centrally managed file, synced only to apps with `features.securityEvents` (templates/security-events).

| File | What it does |
|---|---|
| `backend/src/standard/security-events.ts` | `createSecurityEvents(options)` returns `{ middleware, flush, start, stop }` |

## What is sent

One event per kind and window (default 60 seconds), never one per request: `app.unauthorized` (401), `app.forbidden` (403) and `app.rate_limited` (429), each with `details: { count, window, distinctIps, topPaths }`. Paths keep two segments and no query string (a query string can carry a token). The user id and IP of single requests are not sent. The source is the intake token's name.

A failed send is one log line and the batch is dropped; the send has a 2 second limit. Without `SECURITY_EVENTS_URL` (`http://shared-security-api:3118/events`) and `SECURITY_EVENTS_TOKEN` the file does nothing, so an app can adopt it before shared-security is running.

## Adopting it in an app

1. Turn `features.securityEvents` on in `registry/projects.json`; the next sync PR delivers the file.
2. In `app.ts`: `const securityEvents = createSecurityEvents();`, then `app.use(securityEvents.middleware)` after `requestLog` and before the rate limit and the routes, so 429 and 401 answers are counted.
3. In `server.ts`: `securityEvents.start()` once, and `await securityEvents.stop()` in the shutdown.
4. [User] Join the Docker network `shared-security` in the app's `compose.yaml` and add the app's token from `INTAKE_TOKENS` as `SECURITY_EVENTS_TOKEN` in `.env`. The token is created with the intake tokens in SSM `/sirloinbh/shared-security/intake-tokens`.

shared-ai sends its own events (limit reached, refused tool calls) from its code, with the same contract.
