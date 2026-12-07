# #1551 workout-memo on the strictest tsconfig preset

Turns `features.strictestTsconfig` on (`true`, both workspaces) for workout-memo (sirloinbh/workout-memo#581).
workout-memo's shared contract, backend and frontend, source and tests, compile under the preset (workout-memo#670, #671, #672, #673, #674), and the managed files it needed were fixed centrally (#1543, design-system 1.6.1) and delivered by its sync PR #675. The sync PR for this change should therefore only change `backend/tsconfig.json` and `frontend/tsconfig.json`.

- `registry/projects.json`: `strictestTsconfig: true` for workout-memo.
