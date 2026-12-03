# #1342 Fail CI when an app's entry bundle grows past its budget

## Change

- `scripts/bundle-budget.mjs` (delivered to apps as `.standards/bundle-budget.mjs`): finds the entry chunk from `dist/index.html`, sums the gzip size of every `.js` file, prints a table into the job summary, and exits 1 over a budget with a message that points to route-level code splitting.
- `reusable-app-ci.yml`: inputs `entry-budget-kb` and `total-budget-kb` (default 0, report only) and a verify step after `npm run check` has built the frontend.
- `docs/conventions/performance.md`: the budget and route-level code splitting as the fix.
- `scripts/test/bundle-budget.test.mjs`: a large import in the entry fails with the budget message.

## Registry and template (decision A, coordinator)

- `registry/projects.schema.json`: optional `features.bundleBudget { entryKb, totalKb }` and `features.coverageFloor` (#1338). Missing means 0, which only reports.
- `scripts/lib/vars.mjs` fills the defaults; `templates/app/.github/workflows/ci.yml.tmpl` passes them to the reusable workflow, and the expanded `ci.yml` of public apps carries the values.
- No app sets a budget yet. Budgets (current size plus 10%) come from the sizes the first synced CI runs print in their job summaries; that is a follow-up in the registry, so #1342 stays open until then.
- No Vite manifest is read: the entry chunk comes from `index.html`.

## Verification

- `npm run check`; `UPDATE_SNAPSHOT=1 npm test` for the new delivered file.
