# #1424 Make the mobile e2e project opt-in

## Why

The mobile Playwright project from #1349 failed 3 specs in workout-memo#590 (real sideways scroll at 320px, two timeouts on mobile), and every app would hit it in the next sync wave.

## Changes

| File | Change |
|---|---|
| `registry/projects.schema.json` | New optional `features.mobileE2e` (boolean, default off) |
| `scripts/lib/vars.mjs` | Template var `e2e.mobileProject`: the project line when the flag is on, empty otherwise |
| `templates/e2e/playwright.config.ts.tmpl` | Only the `desktop` project plus `{{e2e.mobileProject}}` |
| `scripts/test/e2e-mobile.test.mjs`, `docs/test-config.md` | Tests and docs |

## Notes

Apps turn the flag on in `registry/projects.json` after their specs pass on a phone (epic #1314). The sync snapshot does not change.
