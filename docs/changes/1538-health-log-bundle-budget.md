# Raise the health-log total bundle budget to 255 KiB (#1538)

health-log main CI failed on the JavaScript total (232.7 KiB gzip, budget 232; sirloinbh/health-log#481). The total counts lazy chunks, and the Dashboard charts (#436, about +4 KiB) and the planned bottom sheet, combobox and stepper (#434, about +12 KiB) need room, so no code-only fix exists.

| File                    | Change                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| `registry/projects.json` | health-log `features.bundleBudget.totalKb` 232 to 255; `entryKb` stays 229, so first load is still guarded |

The user decided this on 2026-12-07 (comment on health-log#481). 255 is in line with plan-routine (254) and life-journal (257). The next health-log sync PR carries `total-budget-kb: 255`.
