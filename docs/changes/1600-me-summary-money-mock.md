# #1600 Turn on the standard `GET /api/me/summary` for money-ledger and mock-trading

- Issue: https://github.com/sirloinbh/project-standards/issues/1600 (epic #1588)
- Branch: `feat/1600-me-summary-money-mock`

Both apps now have `user_id` and row-level security (money-ledger#536 and mock-trading#99, merged and deployed 2026-12-16), which `features.meSummary` needs.

## Changes

- `registry/projects.json`: `features.meSummary: true` for money-ledger and mock-trading, so the next sync PR delivers `backend/src/standard/me-summary.ts` to them.
- Generated docs and the sync snapshot follow from that.

## Next (in each app, after the sync PR)

- Call `registerMeSummary` after the sign-in with the counted tables, a two-user test, and `ME_SUMMARY_TOKEN` in `compose.yaml` (as study-log#717 did).

## Verification

- `npm run check`.
