# #585 and mock-trading#33: study-log and mock-trading on the strictest tsconfig preset

Turns `features.strictestTsconfig` on (`true`, both workspaces) for study-log (study-log#585) and mock-trading (mock-trading#33).
The managed backend files are strictest-clean (#1506) and the shared UI kit is since design-system 1.4.1 (#249), so the
sync PR delivers `backend/tsconfig.json` and `frontend/tsconfig.json` extending `strictest.json`. The app-owned code that
does not compile under the preset is fixed in each app's sync PR.

- `registry/projects.json`: `strictestTsconfig: true` for study-log and mock-trading.
- `scripts/test/templates.test.mjs`: the "flag off" case sets the flag explicitly, because study-log is no longer off.
