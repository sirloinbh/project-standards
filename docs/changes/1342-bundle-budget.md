# #1342 Fail CI when an app's entry bundle grows past its budget

## Change

- `scripts/bundle-budget.mjs` (delivered to apps as `.standards/bundle-budget.mjs`): finds the entry chunk from `dist/index.html`, sums the gzip size of every `.js` file, prints a table into the job summary, and exits 1 over a budget with a message that points to route-level code splitting.
- `reusable-app-ci.yml`: inputs `entry-budget-kb` and `total-budget-kb` (default 0, report only) and a verify step after `npm run check` has built the frontend.
- `docs/conventions/performance.md`: the budget and route-level code splitting as the fix.
- `scripts/test/bundle-budget.test.mjs`: a large import in the entry fails with the budget message.

## Not done here

- Per-app budgets in the registry (current size plus 10%) and their wiring in `ci.yml.tmpl`: waits on the coordinator's answer on editing the registry (asked with #1338). Until then no app sets a budget, so CI only reports the sizes.
- No Vite manifest is read: the entry chunk comes from `index.html`, which needs no build option in the apps.

## Verification

- `npm run check`; `UPDATE_SNAPSHOT=1 npm test` for the new delivered file.
