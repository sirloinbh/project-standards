# #1389 (also #1281) The scaffold pins playwright-core and ships Prettier-shaped code

## Why

A fresh scaffold failed `npm run check` in two ways (found in news-digest#33 and mock-trading#1271):

- `@axe-core/playwright` accepts any `playwright-core`, so a fresh lockfile hoisted the newest one next to `@playwright/test`'s own copy, and `tsc -p e2e/tsconfig.json` failed with a duplicate `Page` type.
- Ten rendered files were not Prettier-formatted.

## Changes

| File | Change |
|---|---|
| `templates/index.json` | Managed field `overrides.playwright-core` for the `app` `package.json`, taken from the `@playwright/test` version in `versions.json`. Scaffolds get it, and existing apps get it through the next sync PR, so the two versions cannot drift |
| `scaffold/app/backend/src/{server,openapi}.ts`, `backend/test/{openapi,rate-limit}.test.ts` | Formatted the way Prettier prints them (static code, no project values) |
| `scripts/scaffold.mjs` | The closing hint says to run `npm run format` before `npm run check` |
| `scripts/test/scaffold.test.mjs` | Checks `overrides.playwright-core` equals the `@playwright/test` version |

## Not changed

Doc tables and the starter overview text depend on project values (column widths, line length), so a template cannot be pre-formatted. They stay covered by the `npm run format` step already in the README "Add a new project" step 9. Prettier is not available in this repo, so a test cannot run it; the `scaffold-tests` CI job could run `npm run format:check` after `npm install` (CI files belong to another lane, so this is only suggested).

## Tests

`npm run check`: 752 pass, 0 fail. The new scaffold test fails without the `overrides` field. The standards-check and templates tests expect the new managed field.
