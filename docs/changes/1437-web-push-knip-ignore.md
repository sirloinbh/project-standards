# #1437 The sync adds the Web Push frontend file to the knip ignore list

## Why

An app with `webPush` on receives `frontend/src/lib/web-push.ts` before its own code imports it. knip-strict reports it as an unused file, so the sync PR is red (news-digest#58, plan-routine) and the wiring PR cannot build on it. `knip.json` is a managed file, so the app cannot edit it.

## Changes

| File | Change |
|---|---|
| `scripts/lib/sync-plan.mjs` | `KIT_SOURCE` also matches `templates/web-push/`, so `kitKnipIgnores` lists the Web Push frontend file next to the UI kit paths. The backend file is already under `backend/src/standard/**` |
| `scripts/test/knip.test.mjs` | Covers the new path and the exact text of the ignore list |

## Notes

When the app uses the file, knip prints a "Remove from ignore" hint, the same as for the UI kit; it does not fail the run.
