# life-journal#331 life-journal on the strictest tsconfig preset

Turns `features.strictestTsconfig` on (`true`, backend and frontend) for life-journal. Its source and tests compile under the five flags since life-journal#384, the delivered kit files are strictest-clean (design-system 1.8.0), and the feedback template was fixed in #1562, so the sync PR changes only `backend/tsconfig.json` and `frontend/tsconfig.json` and refreshes `backend/src/standard/feedback.ts`.

- `registry/projects.json`: `strictestTsconfig: true` for life-journal.

Merge the open sync PR in life-journal first (an open sync PR blocks central changes), then run the `sync` workflow after this merge.
