# The Level menu in an app

The Level menu ([ADR-0032](adr/0032-goal-levels.md)) is built once here and delivered to every app by sync (#1268). An app adds only its migration, two lines of backend wiring, and the menu item. The goal values are personal: the owner enters them on the app's Lv0 setup screen, and they never go into a repository, issue, PR or log (ADR-0032 section 10).

## What sync delivers

| File in the app | What it is |
|---|---|
| `backend/src/standard/level.ts` | The `/api/level` routes, their Zod input schemas, `levelOperations` for OpenAPI, and the ladder computation. Every target, rate, status, date and re-plan comes from `@sirloinbh/goal-levels` |
| `backend/src/standard/level-tables.sql` | The seven tables. The app copies this file into its own migration |
| `backend/test/standard-level.test.ts` | Unit tests, a check that the app's migration is an unchanged copy of the SQL, and a route test that runs when `TEST_DATABASE_URL` is set (in its own temporary schema) |
| `frontend/src/level/level-page.tsx` | `LevelPage`, the `/level` screen: metric switch, current level card, result entry, the Lv0 to Lv11 ladder, target changes, re-plan, plan history, sub-goals, linked goals |
| `frontend/src/level/level-setup.tsx` | The Lv0 setup screen, shown until the plan is fixed |
| `frontend/src/level/level-model.ts` | The `GET /api/level` types and display helpers |
| `frontend/src/level/level-page.test.tsx` | Page tests with a stubbed API |

The design-system components (`frontend/src/components/goal-level/`) and the package `@sirloinbh/goal-levels` arrive the same way (design-system v1.2.0, #1262). `knip.json` and `.prettierignore` already list the managed files.

## What the app adds

1. **Migration.** Copy `backend/src/standard/level-tables.sql` unchanged to `database/migrations/NNN_level_tables.sql`, with the app's next number. The runner needs one order per app, so the number stays the app's own. `standard-level.test.ts` fails if the copy differs.
2. **Routes.** In `backend/src/app.ts`, after `express.json` and the sign-in middleware, and before `notFound`:
   ```ts
   import { registerLevelRoutes } from './standard/level.js';
   registerLevelRoutes(app, pool);
   ```
3. **OpenAPI.** In `backend/src/openapi.ts`, add `...levelOperations` to `operations` (import it from `./standard/level.js`), then run `npm run openapi` to regenerate `docs/openapi.json`. Each entry also describes the answer (#1926), so a test may call `expectResponse(operations, route, answer)`.
4. **API doc.** An app with `docs/api.md` and its `api-contract` test (workout-memo) adds one row per route; the routes are listed in `levelOperations`.
5. **Page and menu.** Render `<LevelPage goal="..." />` on the `/level` route, and add a "Level" menu item that opens `/level`. The `goal` text names the app's long-term goal in plain words, for example "Strength and running"; it is not a personal value.

6. **Backup.** If the app has its own JSON backup or export, add the Level data as an optional `level` section with the helpers in `standard/level.ts` (#1283). Restore runs inside the app's restore transaction:
   ```ts
   import { exportLevel, levelBackup, restoreLevel } from './standard/level.js';
   data.level = await exportLevel(client);                // in the backup snapshot
   level: levelBackup.optional(),                         // in the backup schema, so older files still load
   if (backup.level) await restoreLevel(client, backup.level, mode); // 'replace' or 'merge'
   ```
   `replace` deletes the Level rows first. `merge` restores only while the Level tables are empty and otherwise returns `restored: false`, because an app has one goal and two plans are never mixed. Rows keep their ids, and a file without the section leaves the Level tables unchanged. An app that lists its tables for a full backup leaves the 7 Level tables to this section.

## How it works

- **Setup (Lv0):** `PUT /api/level/setup` saves the dates and metrics while the plan is not fixed. Lv0 results are recorded with `POST /api/level/results` at level 0. `POST /api/level/plan` fixes version 1 (the page allows it only without unsaved edits, and asks first); a curve metric without a baseline takes its latest Lv0 result.
- **Metric ids:** each metric is saved with its id, so a changed key keeps its results. A save that would delete a metric with recorded results answers 409 with the count until `confirmRemoved` names the metric's id; the page asks first (#1786).
- **After fixing:** setup is closed (409). A target change (`POST /api/level/targets`) and a re-plan (`POST /api/level/replan`, from the metric's latest result) each save a new plan version and one `plan_revisions` row with the reason. Old versions stay.
- **Status:** `GET /api/level` computes every rate and status from the current plan on each read; nothing computed is stored. A level is rated only when each curve and hold metric has a result at it, and its rate is the lowest metric rate.
- **Milestones:** items are defined per metric with a level; checking one records a result with its `itemKey`, and unchecking deletes it.
- **Links:** a link stores the other app's project name and level; the page builds the address from `frontend/src/lib/apps.ts` (`https://<app>/level#lv<n>`).
