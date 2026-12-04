# #1409 Lint for dangerouslySetInnerHTML and request data in SQL text

## Why

The threat model (#1347) lists injection and script injection as risks that were only a written rule. With one session cookie valid on every subdomain, one cross-site scripting hole in one app is valuable.

## Changes

| File | Change |
|---|---|
| `packages/eslint-config/index.mjs` | Two `no-restricted-syntax` entries, named `safety/no-dangerous-html` (frontend files) and `safety/no-request-in-sql` (`backend/**/*.ts`); each repeats the default-export selector because the last value wins; both sit before the config-files override |
| `packages/eslint-config/CHANGELOG.md` | Part of 1.3.0 (the tag is not pushed yet, so no 1.4.0) |
| `docs/engineering-handbook.md` | The two rules |
| `scripts/test/packages.test.mjs` | Stub-based tests |

## Scope of the SQL rule

A blanket "template literal with an expression" rule would fail every app: the survey of 10 repos found dozens of `.query()` template literals, nearly all interpolating constant column lists, table names or fragments. The rule therefore flags only a template literal that uses `req`/`request`. It does not catch a value copied out of the request first; the handbook says so.

## Verification

- Real ESLint (the workout-memo clone's installed eslint) against fixtures: `${req.query.sort}`, `${req.body.id}` and a mixed template fail; a constant table name, a `$1` parameter and plain strings pass; `dangerouslySetInnerHTML` fails; a default export in a frontend or backend file still fails.
- Real ESLint over the backend and frontend files of the app repos that exist (the 8 apps, `news-digest`) and `shared-auth`: 0 violations. `dangerouslySetInnerHTML` appears nowhere.
- `npm run check`.
