# 1883. Raise the health-log JavaScript total budget to 262 KiB

- `registry/projects.json`: health-log `features.bundleBudget.totalKb` 255 to 262. The entry budget stays 229 (now 195.8), so first load is still guarded.
- Reason: the Level setup changes (#1786, #1787, #1788) bring the total to 255.4 KiB gzip. The code is already in the lazy Level route, so splitting it further cannot lower the total.
- 262 is a small step that leaves about 7 KiB, less than the usual "current size plus 10%" (281) of `docs/conventions/performance.md`, as for dev-career-portfolio in #1686.
