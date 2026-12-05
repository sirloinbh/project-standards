# Phone share sheet (#1318)

Sharing text, a link or images from another phone app (a browser, a messenger, a camera roll) to a daysofme app opens that app on `/share` with the content, so the owner no longer copies and pastes. It is part of epic #1301 and is off until an app turns on `features.shareTarget` in the registry (user decision 2026-12-05: a POST with files, handled in the service worker).

## What is managed (only with `features.shareTarget`)

| Piece | Where | What it does |
|---|---|---|
| `share_target` | `frontend/public/manifest.webmanifest` | `action: /share`, `method: POST`, `enctype: multipart/form-data`, params `title`, `text`, `url` and `files` (jpeg, png, webp, heic, heif, gif; never SVG) |
| Receiver | `frontend/public/sw.js` (the part is added from `scripts/lib/share-target-sw.js`) | Answers a same-origin `POST /share`: keeps text (2000 characters each) and at most 3 images of 5 MB in IndexedDB (`share-target`, `shares`), drops the rest and counts it in `skipped`, refuses a request over about 16 MB, deletes entries older than an hour, and redirects with 303 to `/share?id=<id>` (`/share?failed=1` on an error) |
| `frontend/src/lib/share-target.ts` | templates/share-target | `readShare(search)` takes the entry once and returns `{ title, text, url, combined, files, skipped, failed }`, or `null`; it also reads a plain GET `/share?text=...`. `readSharedContent` cleans the text and keeps only http and https links |

With the flag off, `sw.js` is byte for byte the same as before and has no fetch handler for `/share`. Sync reviewers: for a sync PR that turns the flag on, check that the `sw.js` change is only the appended receiver block.

## Adopting it in an app

0. Know that knip: the sync adds `frontend/src/lib/share-target.ts` to the app's knip ignore list (#1318), the same as for the UI kit and Web Push, so the file is not reported as unused before the `/share` route imports it. Adopt the route in the same PR as the flag anyway.
1. Turn on `features.shareTarget` in `registry/projects.json` for the app (money-ledger and life-journal first). The next sync changes the manifest and `sw.js` and adds the page file.
2. Add a `/share` route to the app's router. It calls `await readShare(window.location.search)` and opens a prefilled entry from `shared.combined` and `shared.files` (money-ledger: the payment form's memo and receipt photo; life-journal: a new item). Show a notice when `failed` or `skipped` is set. Signed-out users sign in first, and the share is still in IndexedDB when they return to `/share?id=...`. Nothing is written before the user confirms.
3. When quick capture exists (#1313), the route may send `shared.combined` to it instead of a form.
4. The nginx single-page fallback must not answer `POST /share` itself: only the service worker handles it, so a share works after the worker is active (the first visit after install may not have it yet).
5. Android reads the manifest at install time: reinstall the PWA from the home screen to get the share target.

## How to verify

- Central: `scripts/test/share-target.test.mjs` checks the manifest with and without the flag, that `sw.js` is unchanged with the flag off, the receiver (types, sizes, count, origin, expiry, redirect) against a fake IndexedDB, the page file, and the file delivery.
- Real device [User]: install the app on Android Chrome, share a photo and a text from another app, and pick the app in the share sheet. iOS Safari does not support `share_target`.
