# Add the share-target page file to the knip ignore list

An app with `features.shareTarget` receives `frontend/src/lib/share-target.ts` before its `/share` route imports it, and knip-strict then reports the file as unused. Once the route imports it, knip also reports the exports the route does not use (`MAX_SHARED_LENGTH`, `readSharedContent`, `takeShare`), which the app cannot change because the file is managed (money-ledger#493).

`KIT_SOURCE` in `scripts/lib/sync-plan.mjs` now also matches `templates/share-target/`, so the sync adds the file to the app's knip `ignore` list, the same as for the UI kit and Web Push (#1437). `scripts/test/knip.test.mjs` covers the new path and the exact text of the list; `docs/share-target.md` says so. knip prints a "Remove from ignore" hint once the file is used; that does not fail the run.
