# #1548 health-log on the strictest tsconfig preset (backend)

Turns `features.strictestTsconfig` on (`"backend"`) for health-log (sirloinbh/health-log#430, part 2).
health-log's backend source and tests already compile under the preset (health-log#483, #485) and the managed backend
files are strictest-clean (#1506), so the sync PR changes only `backend/tsconfig.json`. The frontend flip (`true`)
waits for the last app-owned frontend files (health-log#434, #437) and for the shared UI kit release (design-system#250).

- `registry/projects.json`: `strictestTsconfig: "backend"` for health-log.
