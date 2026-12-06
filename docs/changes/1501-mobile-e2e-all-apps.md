# #1501 Turn on the phone-width e2e project for the remaining apps

## Why

`features.mobileE2e` (#1349, opt-in since #1424) was on for study-log only (#1430). The round-i brief turns it on for every app after the design-system v1.3.0 pin, as part of epic #1314.

## Changes

| File | Change |
|---|---|
| `registry/projects.json` | `features.mobileE2e: true` for workout-memo, health-log, life-journal, money-ledger, cert-manager, plan-routine, dev-career-portfolio, mock-trading, news-digest |

## Notes

The next sync PR of each app adds the `mobile` project (375x812, touch) to `playwright.config.ts`. That PR's e2e check is the gate: a spec that scrolls sideways or times out on a phone is fixed in that app before its sync PR merges. home is not flipped: it has no code yet.
