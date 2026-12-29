# 1912. Raise the dev-career-portfolio JavaScript budgets to 323 and 195 KiB

- `registry/projects.json`: dev-career-portfolio `features.bundleBudget.totalKb` 310 to 323 and `entryKb` 186 to 195.
- Reason: the Level page changes (#1789 to #1796) bring the total from 307.4 to 310.7 KiB gzip. The code is already in a lazy route, so the entry chunk does not grow.
- Both numbers also fit the design-system 1.12.0 kit (below) and leave about 7 KiB after it, a small step as in #1686.

## What the design-system 1.12.0 kit adds

Measured on 2026-12-30 with a production build of each app's `main` and the central files, once with the pinned kit 1.9.1 and once with the kit of the 1.12.0 release commit (`bb1969e`, not tagged yet). KiB gzip, all JavaScript of the build:

| App | Entry 1.9.1 | Entry 1.12.0 | Total 1.9.1 | Total 1.12.0 |
|---|---|---|---|---|
| dev-career-portfolio | 183.1 | 188.3 | 310.5 | 315.9 |
| health-log | 195.8 | 200.7 | 257.6 | 263.0 |

The local total of dev-career-portfolio is 0.2 KiB below the CI value.
