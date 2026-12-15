# Check shared-auth's app list against the registry (#1651)

## What changed

- `scripts/lib/auth-apps.mjs` reads `backend/src/apps.ts` of shared-auth and compares every registry project that has a subdomain: a missing app, a different display name, a different `auth.mode`, and an app the registry does not know.
- `repoStatus` adds `authApps` for `sirloinbh/shared-auth` only; `renderCompliance` lists the differences in a "Shared-auth app list" section; `countItems` counts each one as a failure.
- The remote report fetches `apps.ts`; an unreadable file is unknown, not a failure.

## Why

shared-auth treats an app that is not in its copy as open. If an owner-only app is added to the registry and the copy is not updated, a non-owner could reach it once sign-up is open (ADR-0033).

## Tests

`scripts/test/auth-apps.test.mjs`: matching copy, drifting copy, unreadable copy, report output.

## Follow-up

The first report will show real drift (the copy lacks mock-trading, news-digest, home and job-hunt and names life-journal differently). It is fixed in shared-auth next.
