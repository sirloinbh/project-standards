# 1926. The API document describes what the shared modules answer

| Module | Entries for the operation table |
|---|---|
| Level | `levelOperations` in `standard/level.ts` (already used by the apps), now with a `response` for all 12 routes |
| Settings | `settingsOperations` in `standard/user-settings-operations.ts` (new) |
| Account summary | `meSummaryOperations` in `standard/me-summary-operations.ts` (new) |
| Feedback and usage | `feedbackOperations` in `standard/feedback-operations.ts` (new) |
| Web Push | `pushOperations` in `standard/web-push-operations.ts` (new) |

`standard/user-data.ts` has no routes, and `POST /api/vitals` answers 204 without a body.

## In each app

- **In the sync pull request:** an app that uses `levelOperations` runs `npm run openapi -w backend` and commits `docs/openapi.json`, or its document test fails. On 2026-12-30 these are cert-manager, dev-career-portfolio, health-log, life-journal, money-ledger, plan-routine, study-log and workout-memo.
- **Later, when an app works on these routes:** replace its own entries with the shared ones, for example `...settingsOperations`. Until then the new files do nothing.

## Decisions

- The entries of the other modules are in their own files, because those modules import only types and the central tests run them without Zod.
- The central tests use a small stand-in for Zod (`scripts/test/zod-stub.mjs`). The Level answers are checked with real Zod and PostgreSQL in `standard-level.test.ts`, which runs in the scaffold job and in every app.
