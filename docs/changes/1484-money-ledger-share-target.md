# #1484 Turn on features.shareTarget for money-ledger

## Purpose

First adopter of the phone share sheet (#1318, docs/share-target.md). One registry key; the app's own `/share` route is a separate PR in money-ledger.

## Changes

- `registry/projects.json`: `features.shareTarget: true` for money-ledger.
- `scripts/test/fixtures/sync-snapshot.json`: the files money-ledger now receives (the sync snapshot lists delivered files).

## Review of the sync PR

The money-ledger sync PR changes `frontend/public/manifest.webmanifest` (a POST `share_target`), adds `frontend/src/lib/share-target.ts` and appends the receiver block to `frontend/public/sw.js`. Check that the `sw.js` change is only the appended block.

## Verification

- `npm run docs`, `UPDATE_SNAPSHOT=1 npm test` (865 pass) and `npm run check`.
