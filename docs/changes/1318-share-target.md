# #1318 Phone share sheet: share_target in the managed manifest and sw.js

Part of #1301. Same shape as `features.webPush` (#1315) and `features.idempotency` (#1466): an optional registry flag, a template folder and one `featureTemplates` entry. User decision 2026-12-05 (option B): a POST with photos, handled in the managed service worker.

| File | Change |
|---|---|
| `templates/app/frontend/public/manifest.webmanifest.tmpl` | `{{manifest.shareTarget}}` after the icons: empty, or a POST `share_target` to `/share` (title, text, url, image files) |
| `templates/app/frontend/public/sw.js` → `sw.js.tmpl` | Renamed (same delivered path) and ends with `{{sw.shareTarget}}`, which is empty without the flag, so the delivered file is unchanged |
| `scripts/lib/share-target-sw.js`, `scripts/lib/vars.mjs` | The receiver block and the two template values from `features.shareTarget` |
| `templates/share-target/frontend/src/lib/share-target.ts` | New managed file: `readShare`, `takeShare`, `readSharedContent` |
| `registry/projects.schema.json`, `sync.config.json` | Optional `features.shareTarget`; one `featureTemplates` entry |
| `docs/share-target.md`, `docs/pwa.md`, `docs/directory-rules.md` | How it works and how an app adopts it |
| `scripts/test/share-target.test.mjs` | Flag off: manifest and `sw.js` unchanged. Flag on: receiver limits (image types only, no SVG, 3 files, 5 MB, request size), origin and path, expiry, redirect, round trip through a fake IndexedDB |

- Sync reviewers: `sw.js` is a fully managed file that every app receives. Only an app with the flag on gets a different `sw.js` (an appended block). No app turns the flag on here, so no downstream file changes.
- The `/share` route in money-ledger and life-journal edits app router files and goes through the app owner lane. The card stays open until a text and a photo shared on Android open a prefilled entry.
