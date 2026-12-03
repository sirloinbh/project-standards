# #1337 Research: should every app share one request and response contract?

## Changes

| File | Change |
|---|---|
| `docs/research/shared-contract-default.md` | The survey (4 apps), the options (status quo, contract by default, types generated from OpenAPI, both) and the recommendation: keep the contract opt-in for shared domain logic and generate frontend payload types from `docs/openapi.json` (needs #1336 adopted and a user-approved generator package) |
| `docs/adr/0026-contract-is-opt-in.md` | One "Update 2026-12-03" paragraph pointing to the note; the decision is unchanged |

## Not done

No package is installed and no app or template changes. The decision to spike a generator is the user's (new dev dependency).

## Tests

`npm run check:docs` passes. The full `npm test` run was stopped once by the low-memory reaper; CI runs the full check (docs-only change).
