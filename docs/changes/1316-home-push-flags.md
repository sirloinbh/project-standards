# #1316 Turn on Web Push and jobs for home

Part of #1316 (weekly review, the push part) and #1315. The weekly review shows on the home screen (sirloinbh/home#4); the owner gets a push on Sunday evening when a new review exists. That needs the shared Web Push module (`templates/web-push`) and the shared job runner file (`templates/jobs`) in `sirloinbh/home`.

## Change

| File | Content |
|---|---|
| `registry/projects.json` | `features.webPush` and `features.jobs` are `true` for home |
| `scripts/test/fixtures/sync-snapshot.json` | The delivered-file list now includes `backend/src/standard/web-push.ts`, `frontend/src/lib/web-push.ts` and `backend/src/standard/jobs.ts` for home |

## Notes

- After this merges, `sync.yml` opens a sync PR in home with the three files. Home's own PR then installs `web-push` and `pg-boss` (`npm install --ignore-scripts --save-exact`, allowed in app repos), adds the `push_subscriptions` migration, the routes and a Sunday job that sends one push when the latest review (shared-ai `POST /api/chat/weekly-review`) is newer than the last push.
- User steps (already known from #1315): store the shared VAPID key pair in SSM, and deploy home. The push stays off without the keys.

## Checks

`npm run docs`, `UPDATE_SNAPSHOT=1 npm test`, `npm run check`.
