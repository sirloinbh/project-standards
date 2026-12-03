# #1345 Engineering handbook for app code

## Why

Each app grew its own structure, and the reviews had to infer the intended layers. A written rule also unblocks the lint boundaries (#1346).

## Changes

| File | Change |
|---|---|
| `docs/engineering-handbook.md` | New: backend layers (routes, services, data, domain) and transaction rules, errors and logging, frontend feature folders, data hooks, mutations and query keys, tests per layer |
| `templates/app/AGENTS.md.tmpl` | Links the handbook from "Skills and docs" |
| `README.md` | Handbook added to the rule documents |

## Notes

- It describes the intended structure for new code. Existing apps move when they touch a file; no app is changed here.
- It points to existing rules instead of repeating them (`directory-rules.md`, `logging.md`, `audit-log.md`, `test-config.md`).

## Tests

`npm test` (763 pass, 0 fail), `docs:check`, `self:check` and `links:check` pass.
