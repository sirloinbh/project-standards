# #1268 Build the Level menu once as a central module for every app

## Why

User decision on 2026-11-29: the Level menu's backend and page would be almost the same in all 8 apps (#1257). Writing them 8 times multiplies review work and lets the apps drift apart, the same reason ADR-0032 put the formulas in one package (#1255).

## Changes

| File | Change |
|---|---|
| `templates/app/backend/src/standard/level.ts` | New managed module: the `/api/level` routes (setup, fix the plan, results, target change, re-plan, sub-goals, links), Zod inputs with English messages, `levelOperations` for OpenAPI, and the ladder computation with `@sirloinbh/goal-levels` |
| `templates/app/backend/src/standard/level-tables.sql` | The seven tables (`goal_settings` added to ADR-0032's six); each app copies it into its own migration |
| `templates/app/backend/test/standard-level.test.ts` | Unit tests, the migration-copy check, and a route test in a temporary schema when `TEST_DATABASE_URL` is set |
| `templates/query/frontend/src/level/` | `LevelPage` (`level-page.tsx`), the Lv0 setup screen (`level-setup.tsx`), the API types and display helpers (`level-model.ts`), and page tests |
| `templates/app/.prettierignore.tmpl`, `templates/app/knip.json` | List the new managed files |
| `scripts/test/fixtures/sync-snapshot.json` | 7 new files for each of the 8 apps |
| `docs/level-menu.md` | How an app adopts the module |
| `docs/adr/0032-goal-levels.md` | Amended: one central module, the seventh table, and the replaced option |

## Design notes

- Routes are registered on the app itself, not on a sub-router, so each app's `openapi` and `api-contract` tests see them; the app spreads `levelOperations` into its operation table.
- Dates are read as text (`::text`), so the pg date parser and the server time zone never shift a day.
- A target change or re-plan locks `level_plans` before it writes the next version, so two changes at once cannot both write the same version.
- Before an app adds the migration and the wiring, nothing calls the module; `knip.json` ignores the files until then.

## Tests

Run in a workout-memo worktree with the files copied in (the app's real config):

- `tsx --test test/standard-level.test.ts` with a local PostgreSQL 17 (`TEST_DATABASE_URL`): 8 pass, including the route test.
- `vitest run src/level`: 4 pass.
- Backend and frontend `typecheck`, ESLint and Prettier on every new file: no problems.
- Central `npm test`: 728 pass, 1 fail (the scaffold contract test, which also fails on a clean `main` on this Mac; CI passes it). The other `npm run check` steps pass.
