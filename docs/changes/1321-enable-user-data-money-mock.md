# #1321 Turn on the per-user data pattern for money-ledger and mock-trading

- Issue: https://github.com/sirloinbh/project-standards/issues/1321 (epic; money-ledger#444, mock-trading#26)
- Branch: `feat/1321-user-data-money-mock`
- User decision 2026-12-16: OK to turn it on for these two apps.

## Changes

- `registry/projects.json`: `features.userData: true` for money-ledger and mock-trading, so the next sync PR delivers `backend/src/standard/user-data.ts` (templates/user-data, #1350) to them.
- Generated docs and the sync snapshot follow from that.

## Not done

- Stage-2 migrations (production data) for both apps stay held until the user approves them.
