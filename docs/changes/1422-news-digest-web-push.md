# #1422 Turn on shared Web Push for news-digest

Part of #1315. news-digest#42 sends Web Push for high job matches and critical findings, so the shared module (`templates/web-push`) must reach that repo.

## Change

| File | Content |
|---|---|
| `registry/projects.json` | `features.webPush` is `true` for news-digest |
| `scripts/test/fixtures/sync-snapshot.json` | Delivered-file list now includes the two web-push files for news-digest |

## Notes

- After this merges, `sync.yml` opens a sync PR in news-digest with `backend/src/standard/web-push.ts` and `frontend/src/lib/web-push.ts`; news-digest#42 builds on it.
- User step (already known from #1315): store the shared VAPID key pair in SSM.
