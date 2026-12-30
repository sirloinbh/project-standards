# Engineering handbook for app code

The intended structure of an app's code: where code goes, how errors and transactions work, and what each layer's tests look like. It writes down what the reviews had to infer from eight different apps (#1334, #1345). New code follows it; existing code moves to it when the file is touched for another reason, and a boundary is enforced by lint only after the app has made its split (#1346).

The detailed API rules (paths, status codes, response shape, IDs) are in [directory-rules.md](directory-rules.md); this handbook is the layer map around them.

## Backend: routes, services, data access, domain

```
backend/src/
├─ routes/<feature>.ts     # HTTP only: parse, call a service, send the answer
├─ services/<feature>.ts   # the use case: one function per thing a user can do
├─ data/<feature>.ts       # SQL only: one function per query, takes a client or pool
├─ domain/<topic>.ts       # pure rules: no Express, no pg, no clock, no I/O
└─ standard/               # centrally managed, never edited in the app
```

| Layer | Does | Must not |
|---|---|---|
| `routes` | Validates input with the Zod schema from `shared/contract.ts`, calls one service function, sends the status and the named body | Run SQL, hold business rules, call another route module |
| `services` | Decides what happens: calls `domain`, opens the transaction, calls `data`, throws `HttpError` | Know about `req` or `res`, build SQL strings |
| `data` | Runs parameterized SQL and maps rows to plain objects | Open a transaction, throw `HttpError`, call a service |
| `domain` | Computes: levels, totals, date ranges, validation that needs no database | Import `express`, `pg`, read the clock or `process.env` (pass the date in) |

- Calls go one way: route → service → data, and service → domain. A job, a tool route (`standard/tools.ts`) or a script calls a **service**, never a route module (the 2026-11-18 review found a job importing a route).
- Small apps may keep a feature in one `routes/<feature>.ts` and a `domain.ts` until it grows; the order of the calls stays the same.

### Transactions

- A service that changes more than one row opens `withTransaction(pool, async (client) => { ... })` from `standard/db.ts` and passes `client` to every `data` function inside it. `data` functions take `Pick<Pool, 'query'>` so they work on a pool or a client.
- One transaction per use case. Never call `pool.query` inside `withTransaction` (it would run outside the transaction).
- Read the data you need to decide **inside** the transaction when the decision depends on it, and take the row lock (`SELECT ... FOR UPDATE`) in the same statement order everywhere to avoid deadlocks.
- Do not catch an error in the middle of a transaction to continue; let it roll back. `withTransaction` keeps the original error even when the rollback fails.
- Side effects that cannot be rolled back (a push, an email) happen after the transaction has committed.

### Data access

- SQL lives in `data/` only, with `$1`-style parameters. Never build a statement from user text.
- BIGINT ids come back as numbers (`setInt8Parser`, ADR-0025, [pg-ids-and-rows.md](conventions/pg-ids-and-rows.md)); map rows to plain objects at the edge of `data`.
- Migrations follow [conventions/database.md](conventions/database.md): numbered files, never edited after merge.

## Errors and logging

- A route never builds an error answer by hand: a service throws `new HttpError(status, 'English message')`, and the managed `errorHandler` sends `{ error }` ([directory-rules.md](directory-rules.md), "Error responses"). Internal text (SQL, stack) never reaches the response.
- Expected failures (not found, duplicate, invalid state) are `HttpError` with 4xx. Anything else is a bug and becomes a 500 that is logged once with the request ID.
- Every request writes one JSON log line, and `requestId` ties the nginx line, the API line and the error together ([logging.md](logging.md)). Log events as `{ event, ... }` objects with `console.log`/`console.error`; never log a token, a password or a full request body.
- A write that changes user data also writes the audit log ([audit-log.md](audit-log.md)).

## Frontend: routes, feature folders, data hooks

```
frontend/src/
├─ app.tsx                 # layout, providers, the `pages` path table
├─ <feature>/              # one folder per screen group (journal/, goals/)
│  ├─ <feature>-page.tsx   # the screen, assembled from smaller components
│  ├─ <thing>.tsx          # components used only by this feature
│  ├─ use-<thing>.ts       # data hooks of this feature
│  └─ index.ts             # what other features may import (the public face)
├─ components/ui/          # design-system components, centrally managed
└─ lib/                    # api.ts, query.ts (managed), small utilities
```

- Screen paths come from the one `pages` table in `app.tsx` ([directory-rules.md](directory-rules.md), "Screen URLs"). Filter state that can be shared goes in the query string.
- A feature imports another feature only through its `index.ts`, never its internals. Shared pieces move to `components/` or `lib/`.
- A screen never calls `fetch`. It uses one API client (`requestJson` in `lib/api.ts`) through the data hooks below, so errors, timeouts and the `{ error }` shape are handled in one place.

### Queries, mutations and keys

- Read with `useApiQuery(apiKey('/api/goals'), '/api/goals')`; write with `useApiMutation(request, { invalidate: [apiKey('/api/goals')] })` (managed `lib/query.ts`, ADR-0027).
- A **query key is the API path plus the parts that change the answer**: `apiKey('/api/goals')` for the list, `apiKey('/api/goals', id)` for one record. Invalidating the list key also refreshes the keys under it.
- Each feature wraps its calls in named hooks (`useGoals`, `useSaveGoal`) in `use-<thing>.ts`; a component never repeats a path string.
- A mutation names the keys it invalidates, and the screen waits for it. Do not write the result into the cache by hand unless an optimistic update is the point of the feature.
- Show `error.message` as the server sent it; show `error.fields` next to the fields. Loading, empty and error states are part of the screen, not an afterthought.

## Testing per layer

| Layer | Test | Where | What it proves |
|---|---|---|---|
| `domain` | `node:test`, no setup | `backend/test/domain/*.test.ts` | The rule on plain inputs, edge cases first. Fast and exhaustive |
| `data` | `node:test` on the test database | `backend/test/data/*.test.ts` | The SQL does what it says, including constraints and a rolled-back transaction |
| `services` | `node:test` with the test database | `backend/test/services/*.test.ts` | The use case end to end below HTTP: the rows after success, nothing changed after failure |
| `routes` | `withApi` and `expectResponse` ([directory-rules.md](directory-rules.md), "OpenAPI") | `backend/test/*.test.ts` | Status, body shape and the documented errors; a fake pool where no database is needed |
| Frontend component | Vitest + Testing Library | next to the file, `*.test.tsx` | What the user sees and can do, by role and name, not by class |
| Browser | Playwright, desktop and mobile projects ([test-config.md](test-config.md)) | `e2e/*.spec.ts` | The main paths, accessibility (axe) and no sideways scroll |

- Test the layer that holds the rule. A level calculation is tested in `domain`, not through a route.
- Use fixed dates and fixed data; never depend on today's date or on rows another test left behind (specs run twice, in two projects).
- A bug fix starts with a failing test at the lowest layer that can show the bug.
- `npm run check` must pass before every commit and PR.

## Enforced boundaries (lint)

`@sirloinbh/eslint-config` 1.3.0 can fail lint when a layer rule above is broken (#1346). It is opt-in per app: set `features.boundaries: true` in `registry/projects.json` after the app has made its split, and the next sync PR turns it on in the managed `eslint.config.mjs`.

| Rule | Fails when |
|---|---|
| `boundaries/routes-do-not-import-routes` | a file in `backend/src/routes/` imports a sibling route module (only `./shared` is allowed) |
| `boundaries/only-the-app-imports-routes` | a file in `backend/src/` other than `routes/`, `app.ts` and `server.ts` imports a route module (a job, a tool or a script) |
| `boundaries/features-share-only-their-index` | a file in `frontend/src/<feature>/` imports `../<other-feature>/<file>`, or `../../<other-feature>/<file>` from a nested folder (1.3.1); `../<other-feature>` (its `index`), `components/`, `lib/` and `test/` are allowed |

- The rules read paths only: an app without `routes/<feature>.ts` or feature folders is not affected, so turn the flag on in the PR that finishes the split, with the lint passing.
- The icon rule of the design system (`iconImportConfig()`) uses the same ESLint rule (`no-restricted-imports`). ESLint keeps only the last value for a file, so the config takes it as the option `iconImports` and merges the two. Never add a second entry that sets `no-restricted-imports`.

## Strictest TypeScript (opt-in per app)

`@sirloinbh/tsconfig` 1.1.0 has a `strictest` preset (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`). Set `features.strictestTsconfig: true` in `registry/projects.json` and the managed `backend/tsconfig.json` and `frontend/tsconfig.json` extend it after their entry preset (#1506). `"backend"` turns it on for `backend/tsconfig.json` only, for an app whose frontend waits for the design-system kit release (#1513). The flag is off by default and an app turns it on in its own PR, after its own code compiles under it. The managed backend files, the `standard/` tests and the auth-client types compile under it; the shared UI kit and its `lib/` files follow when design-system releases the same fixes. The compliance report column "Strict tsconfig" shows how many of the app's tsconfig files extend the preset.

Habits the preset asks for: read an environment variable or an index-signature key with brackets (`process.env['HOST']`), handle the `undefined` that an index or `.at()` read returns, and do not assign `undefined` to an optional property (leave the key out, or declare it `?: T | undefined`).

## Unsafe HTML and SQL (lint)

`@sirloinbh/eslint-config` 1.3.0 fails lint on two forms (#1409). There is no option: they are on for every app, because one cross-site scripting hole is valuable while the session cookie is valid on every subdomain (docs/security/threat-model.md).

| Rule | Fails when |
|---|---|
| `safety/no-dangerous-html` | a file in `frontend/src` uses the `dangerouslySetInnerHTML` attribute. Render text or React elements instead |
| `safety/no-request-in-sql` | a file in `backend/` passes a template literal to `.query()` that uses `req` or `request` (`${req.query.sort}`). Pass the value as a parameter: `query('... WHERE id = $1', [id])` |

- The SQL rule reads syntax only: a constant fragment (`${columns}`, `${table}`) is allowed, and a value copied out of the request first (`const sort = req.query.sort; ... ${sort}`) is not caught, so keep parameterizing every value and allow-list any identifier that comes from a user.
