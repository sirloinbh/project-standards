# #1513 features.strictestTsconfig: backend only

## Why

The managed backend files are strictest-clean (#1507), but the shared UI kit is not until design-system#250 is released and pinned. One boolean made an app adopt both sides at once (lane-2 request).

## Changes

| File | Change |
|---|---|
| `registry/projects.schema.json` | `features.strictestTsconfig` is `true`, `false` or `"backend"` |
| `scripts/lib/vars.mjs` | `"backend"` extends the strictest preset in `backend/tsconfig.json` only |
| `scripts/test/templates.test.mjs`, `docs/engineering-handbook.md` | Test and docs |

## Notes

`true` still means both sides. The compliance column counts tsconfig files that extend the preset, so a backend-only app shows `△ 1/2`.
