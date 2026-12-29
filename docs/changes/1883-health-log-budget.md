# 1883. Raise the health-log JavaScript total budget to 270 KiB

- `registry/projects.json`: health-log `features.bundleBudget.totalKb` 255 to 270. The entry budget stays 229 (now 195.8), so first load is still guarded.
- Reason: the Level changes (#1786 to #1796) bring the total to 257.6 KiB gzip. The code is already in the lazy Level route, so splitting it further cannot lower the total.
- The design-system 1.12.0 kit brings it to 263.0 KiB (measured, see the record of #1912). 270 leaves about 7 KiB after that, less than the usual "current size plus 10%" of `docs/conventions/performance.md`, as for dev-career-portfolio in #1686.
