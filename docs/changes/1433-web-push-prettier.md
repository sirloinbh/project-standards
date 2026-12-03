# #1433 Format the shared Web Push frontend file with the apps' Prettier

The first sync of `frontend/src/lib/web-push.ts` (#1315) to plan-routine failed the app's `format:check`, because the template was not formatted with the shared Prettier config. The file is now formatted as the apps' Prettier writes it; no behavior changes.

| File | Content |
|---|---|
| `templates/web-push/frontend/src/lib/web-push.ts` | Formatted with `prettier --write` (app config) |
| `scripts/test/fixtures/sync-snapshot.json` | Hashes updated if the snapshot lists them |
