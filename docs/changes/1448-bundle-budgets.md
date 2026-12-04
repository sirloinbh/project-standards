# #1448 Per-app bundle budgets

## Why

#1342 added the CI bundle budget with every budget at 0 (report only). The first synced CI runs on main print the sizes, so the budgets can be set.

## Changes

`registry/projects.json`: `features.bundleBudget` for 9 apps = the measured gzip size plus 10%, rounded up (KiB).

| App | Entry now → budget | Total now → budget |
|---|---|---|
| workout-memo | 225.8 → 249 | 460.3 → 507 |
| study-log | 163.4 → 180 | 571.5 → 629 |
| health-log | 208 → 229 | 210 → 232 |
| life-journal | 209.2 → 231 | 211.2 → 233 |
| money-ledger | 264.4 → 291 | 389 → 428 |
| cert-manager | 194.5 → 214 | 196.5 → 217 |
| plan-routine | 206.8 → 228 | 208.8 → 230 |
| dev-career-portfolio | 215.5 → 238 | 217.5 → 240 (reset in #1464 to 186 and 271 after the lazy pages) |
| mock-trading | 174.4 → 192 | 285.9 → 315 |

The sizes are from the "Bundle budget" step of the latest successful `ci` run on main of each app (2026-12-04).

## Not set

news-digest (168.1 / 170.1 KiB) stays report-only: it is still growing feature by feature, and a 10% budget would fail its feature PRs. Set it once its screens settle. `home` has no frontend yet.

## Effect

The budgets arrive with the next sync PRs (`ci.yml`). A PR that grows the entry chunk or the total JavaScript past the budget fails CI; the message says to lazy-load the heavy route or raise the budget here with a reason.
