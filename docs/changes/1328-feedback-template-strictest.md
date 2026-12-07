# #1328 Make the feedback template strictest-clean

`templates/feedback/backend/src/standard/feedback.ts` read `rows[0]` and `row.id` on an index signature, which fails `noUncheckedIndexedAccess` and `noPropertyAccessFromIndexSignature`. An app that turns on `features.strictestTsconfig` and `features.feedback` (life-journal, life-journal#331) could not compile. The path split now falls back to an empty string and the row fields use bracket access. No change in behaviour.

Verification: `npm run check`; a `tsc` run of the delivered file in life-journal under the five strictest flags is clean after the sync.
