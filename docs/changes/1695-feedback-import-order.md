# Separate the import groups in feedback.ts (#1695)

`templates/feedback/backend/src/standard/feedback.ts` listed `node:crypto` and `express` in one group, so `simple-import-sort` failed lint in life-journal on its sync PR. A blank line now separates the two groups.

## Checks

- `npm run check`.
