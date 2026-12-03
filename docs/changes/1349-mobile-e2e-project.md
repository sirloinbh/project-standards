# #1349 A phone-width e2e project that fails on horizontal overflow

## Why

Apps are used mostly from a phone (#1314), but e2e ran on a desktop viewport only, so a page that scrolls sideways passed.

## Changes

| File | Change |
|---|---|
| `templates/e2e/playwright.config.ts.tmpl` | Two projects: `desktop` and `mobile` (375x812, touch, `isMobile`). `mobile` sets `ignoreSnapshots` so visual baselines stay desktop only |
| `templates/e2e/e2e/support/overflow.ts` | New managed file: `expectNoHorizontalOverflow(page)` and a `test` with an automatic check of each test's last page |
| `templates/app/.prettierignore.tmpl` | The new managed file is left to Prettier's ignore list |
| `scaffold/app/e2e/overview.spec.ts` | Uses the helper instead of its own 360px test |
| `scripts/test/e2e-mobile.test.mjs`, `scripts/test/fixtures/sync-snapshot.json` | Tests and the delivered file list |
| `docs/test-config.md` | The phone-width project |

## Notes

- Existing specs keep importing `test` from `@playwright/test`; they run in both projects, and they only get the automatic check when they import `test` from `./support/overflow.js`. Adopting it per app is a follow-up under #1314.
- Specs now run twice, so a spec that depends on data from an earlier run can fail in the mobile project. workout-memo's CI shows whether any does.

## Tests

`npm run check`: 755 pass, 0 fail.

## Update (#1424)

The mobile project is now opt-in with the registry flag `features.mobileE2e` (default off): the first sync wave failed 3 specs in workout-memo#590.
