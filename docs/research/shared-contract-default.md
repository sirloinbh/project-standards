# Should every app share one request and response contract? (#1337)

Surveyed on 2026-12-03. I read shallow clones of `origin/main` of workout-memo, health-log, money-ledger and life-journal (grep and line counts only, nothing installed), the registry, ADR-0026 and the code of the managed OpenAPI builder. The question: should the opt-in contract of [ADR-0026](../adr/0026-contract-is-opt-in.md) become the default, so frontend and backend import one schema per endpoint?

## 1. What exists today

| App | `features.contract` | `shared/contract.ts` | Importers (backend / frontend) |
|---|---|---|---|
| workout-memo | on | 1642 lines: schemas, enums and the domain rules of the analysis (`analyze`, `bodyParts`) | 12 / 33 |
| money-ledger | on | 54 lines | 23 / 12 |
| health-log | on | 37 lines | 9 / 5 |
| life-journal | off | a file is still present (193 lines) | 8 / 3 |
| the other 6 apps | off | none or a stub | none |

- Everywhere, API payload types are written by hand in the frontend: 24 to 43 files per surveyed app declare `export type X = { ... }`.
- Enums exist twice: 8 to 26 `z.enum([...])` in the backend of each surveyed app, 9 to 16 string unions or `as const` arrays in its frontend.
- All 10 active apps have `features.openapi` on and a committed `docs/openapi.json`; a test fails when it is stale. Since #1336 a route can describe its response with a Zod schema (`response: ['Name', schema]`) and `expectResponse` checks real answers against it. workout-memo already reads the document in its component tests (`frontend/src/test/contract-api.ts`, `features.msw`).

## 2. What "a shared contract" has to solve

1. **Duplicate payload types**: the frontend type can drift from what the backend sends.
2. **Duplicate enums**: a value added in the backend and missing in the frontend.
3. **Shared domain rules**: logic that both sides run (workout-memo's analysis). This is code, not a type, and only workout-memo has it.

## 3. Options

| Option | Solves 1 | Solves 2 | Solves 3 | Cost |
|---|---|---|---|---|
| A. Status quo (ADR-0026: opt-in) | no | no | yes where on | none |
| B. Contract on by default: one `shared/contract.ts` per app with a Zod schema per endpoint, imported by both sides | yes | yes | yes | A schema file in 10 apps (a migration PR per app, each a production deploy); Zod in the frontend bundle; the contract and the `docs/openapi.json` operation table must be kept in step by hand |
| C. Generate the frontend types from `docs/openapi.json` | yes | yes (as unions) | no | One dev-only generator package (new dependency, user approval, review of its release); a `types:generate` script and a freshness check like `openapi.json`; no runtime code in the browser |
| D. A + C: keep the contract opt-in for shared domain logic, generate payload types for everything else | yes | yes | yes where on | Same as C |

## 4. Findings

- B is the most work and puts a second place to maintain beside the OpenAPI table. Its extra benefit over C is shared **validation at runtime in the browser** (a form that checks with the same schema), which no app asked for; the forms use their own small checks.
- C reuses what exists and is already tested: the backend Zod schemas are the single source, the document is generated from them (`schemaOf(..., 'output')`), and `expectResponse` proves the real answers match. The frontend type then cannot drift without a failing generate-and-diff check.
- Domain rules shared by both sides (problem 3) are real only in workout-memo, where the contract is already on. ADR-0026's "revisit when two or more apps duplicate the same enum" is now met for enums (problem 2), but the better fix for an enum is a generated union, not a shared package.
- The decisive input is #1336: until routes describe their responses, C would generate types for requests only. The scaffold, the helper and the rule exist; each app still has to add `response` to its routes (workout-memo first).

## 5. Recommendation

**Option D.** Keep ADR-0026 as it is (opt-in, for shared domain logic) and make "payload types come from the OpenAPI document" the default way to remove hand-written frontend types.

1. Finish #1336 in workout-memo: a `response` schema for every 2xx route.
2. A spike in workout-memo (one PR): generate `frontend/src/lib/api-types.ts` from `docs/openapi.json` with a pinned generator, add `types:check` (generate and diff, like `openapi`), and replace the hand-written types of one screen group. Measure the review effort and the bundle (types only, so zero runtime).
3. If the spike holds: a central card for the generator script and check in the managed files (apps adopt one at a time), and an ADR that records "API types are generated from OpenAPI; the contract stays opt-in for shared logic". ADR-0026 gets a one-line pointer to it.

## 6. Decision needed

The spike installs a new dev dependency, which is outside the pre-approved scope, so it needs the user's approval and the usual package review (release age, license, install scripts, provenance) before any install. Until then nothing changes: no app, no template and no ADR is edited by this note except a pointer added to ADR-0026.
