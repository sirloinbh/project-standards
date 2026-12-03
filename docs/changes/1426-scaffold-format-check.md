# #1426 The scaffold-tests CI job checks Prettier formatting

## Why

#1389 formatted the scaffold's static files by hand and suggested a CI step to keep them formatted. Two static test files had drifted again, so a new app failed `format:check` on its first run.

## Changes

| File | Change |
|---|---|
| `.github/workflows/ci.yml` | `scaffold-tests` runs `npm run format:check` after `npm install`, skipping Markdown and `frontend/src/app.tsx` |
| `scaffold/app/backend/test/{openapi,sign-in}.test.ts` | Formatted the way Prettier prints them (static code) |

## Not checked

Markdown and `frontend/src/app.tsx` contain project values (summary, display name), so their line breaks depend on the value length. They stay covered by the `npm run format` step in the README "Add a new project".

## Tests

A fresh `study-log` scaffold passes `format:check` with those two exclusions once the two files are formatted (seven files were reported before). `npm run check` result is in the PR.
