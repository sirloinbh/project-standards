# #1606 Shared security events middleware for the apps

- Issue: [#1606](https://github.com/sirloinbh/project-standards/issues/1606) (apps part; the proxy part is sirloinbh/shared-security#6, the shared-ai part is another lane)
- Branch: `feat/1606-app-security-events`

## Changes — 2026-12-16

New feature `features.securityEvents` with the managed file `templates/security-events/backend/src/standard/security-events.ts`: `createSecurityEvents` counts 401, 403 and 429 answers and sends one aggregated event per kind per minute to the shared-security intake. No query strings, no per-request rows, a failed send is one log line, and it does nothing without `SECURITY_EVENTS_URL` and `SECURITY_EVENTS_TOKEN`. The flag is off for every app; each app turns it on with its own wiring PR. Docs: `docs/security-events.md`.

## Verification

- `node --test scripts/test/backend-security-events.test.mjs`: 6 passed (a burst of 50 429s is one event).
- `npm run check`: see the PR.
