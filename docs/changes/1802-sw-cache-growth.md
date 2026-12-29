# 1802. The service worker no longer keeps old build files

## What changed

- `templates/app/frontend/public/sw.js.tmpl` does not handle `/assets/` any more. It put every hashed build file into the cache `static-v1` and nothing removed the files of earlier deploys.
- `VERSION` is `v2`, so the first activation deletes `static-v1` with everything in it. The new cache holds only `offline.html`.

## Decisions

- **No second cache instead of pruning one.** nginx sends `/assets/` as `immutable` for a year, so the browser's own cache already serves them without a request and removes old ones. The pages do not work offline, so the copy in the service worker had no use of its own.

## Verification

- `scripts/test/pwa.test.mjs`: a browser with a `static-v1` cache visits after two deploys; the cache holds only `offline.html`, a page loads from the network, and without a connection the offline page is shown.
- Not checked: a real browser on a deployed app.
