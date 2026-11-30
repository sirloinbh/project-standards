# #1297 The sync delivers the jobs standard file to mock-trading

## Why

The mock trading backend (mock-trading#17) runs background jobs: the daily price fetch, the day-trade sales, the long-hold questions and the KRX holiday calendar. It copied the managed `backend/src/standard/jobs.ts` from money-ledger by hand, because mock-trading had `features.jobs: false`. A managed file the sync does not own would miss later central fixes.

## Changes

| File | Change |
|---|---|
| `registry/projects.json` | `features.jobs` is `true` for mock-trading |
| `scripts/test/fixtures/sync-snapshot.json` | mock-trading's file list gains `backend/src/standard/jobs.ts` |

The file mock-trading already has is the same as the template, apart from the managed-file header that the sync adds.

## Tests

- `npm run sync:preview`: `.local/sync-preview/mock-trading/backend/src/standard/jobs.ts` is rendered.
- `UPDATE_SNAPSHOT=1 npm test`: the only snapshot change is the line above.
- `npm run check`: 734 pass and 1 fails, "without features.contract the scaffold ... passes standards-check". It fails the same way on unchanged `main` on this macOS machine (see #1271). The remaining check steps pass.
