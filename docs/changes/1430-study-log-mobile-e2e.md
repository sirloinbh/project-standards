# #1430 Turn on the phone-width e2e project for study-log

## Why

`features.mobileE2e` (#1349, opt-in since #1424) was on for no app. The user approved turning it on for study-log on 2026-12-04, as part of sirloinbh/study-log#578.

## Changes

| File | Change |
|---|---|
| `registry/projects.json` | study-log `features.mobileE2e: true` |

## Notes

The next study-log sync PR adds the `mobile` project (375x812, touch) to `playwright.config.ts`. That PR's e2e check is the gate: a spec that scrolls sideways or times out on a phone has to be fixed in study-log before the sync PR merges. No other app's synced files change.
