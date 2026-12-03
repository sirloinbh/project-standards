# #1336 Response bodies in the managed OpenAPI, checked against real answers

## Why

The 2026-11-18 review found `docs/openapi.json` without response schemas: mocks return empty bodies and the published contract can drift from what the API sends.

## Changes

| File | Change |
|---|---|
| `templates/app/backend/src/standard/openapi.ts` | `Operation.response: [name, ZodType]`; the document describes it as the output type under `components.schemas`; `schemaOf(schema, io)`; `errorStatuses(op)` shared with the checker; clear errors for a name used for two schemas, `response` with `produces`, and `response` on a 204 |
| `templates/app/backend/test/standard/response.ts` | New managed helper: `responseProblems` and `expectResponse` (documented status, success body matches the schema with no extra fields, error body is `{ error }`) |
| `scaffold/app/backend/src/openapi.ts`, `docs/openapi.json.tmpl`, tests | The starter `health` and `me` routes have response schemas, and their tests use `expectResponse`; a deliberately wrong answer is shown to fail |
| `templates/app/.claude/rules/backend.md`, `docs/directory-rules.md` | The rule |
| `scripts/test/backend-response.test.mjs` | Unit tests with stand-in schemas |

## Left for the app cards

"Adopt it in workout-memo first" and "workout-memo's openapi.json has response schemas for every 2xx" are app work (every route needs its Zod response schema). Card for workout-memo to be filed under #1331; the other apps follow in their own epics. This record covers only the central part, so #1336 stays open until workout-memo adopts it.

## Tests

`npm test`: 763 pass, 0 fail; the registry, docs, self, packages, workflows, secrets and links checks pass. The scaffold-tests CI job runs the scaffold backend tests with real Zod.
