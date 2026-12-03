# #1423 Turn on the shared Web Push module for plan-routine

Part of #1301, follows #1315. `features.webPush` is now `true` for plan-routine, so the sync delivers `backend/src/standard/web-push.ts` and `frontend/src/lib/web-push.ts` to it. plan-routine then replaces its own push code with the module in its own PR.

## Change

| File | Content |
|---|---|
| `registry/projects.json` | `webPush: true` for plan-routine |
| `scripts/test/fixtures/sync-snapshot.json` | The two files plan-routine now receives (`UPDATE_SNAPSHOT=1 npm test`) |
