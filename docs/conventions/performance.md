# Frontend performance budgets

Each app has a budget for the JavaScript its browser loads at start (#1342, part of #1333). CI measures the gzip size of the built `frontend/dist` and prints it in the job summary of every PR.

| Measure | What it is |
|---|---|
| Entry chunk | The module script `dist/index.html` loads |
| JavaScript total | Every `.js` file in `dist` |

- The budget is set per app in the central registry (`features.bundleBudget`, KiB gzip), starting at the current size plus 10%. A budget of 0 only reports.
- A PR over a budget fails the `verify` job with the message "Bundle budget".
- **The fix is route-level code splitting**: load each screen with `React.lazy` and a dynamic `import()` in the router so it stays out of the entry chunk. Raise a budget only with a reason in the PR.
- The budget is a gzip size because the browser gets gzip: each app's nginx compresses text answers of 1 KB or more, `/api/` JSON included (#1801).
- The check is `scripts/bundle-budget.mjs`, delivered to the apps as `.standards/bundle-budget.mjs` and run by `reusable-app-ci.yml` after `npm run check` has built the frontend.
