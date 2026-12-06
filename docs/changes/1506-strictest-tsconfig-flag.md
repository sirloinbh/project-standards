# #1506 features.strictestTsconfig and strictest-clean managed files

## Why

User decision A (round i): the strictest tsconfig preset is a per-app registry flag. Apps could not turn it on because the managed files failed it (about 90 backend and 100 frontend errors per app, mostly TS4111 and unchecked index reads).

## Changes

| File | Change |
|---|---|
| `registry/projects.schema.json` | Optional `features.strictestTsconfig` (default off) |
| `scripts/lib/vars.mjs`, `templates/app/{backend,frontend}/tsconfig.json.tmpl` | `tsconfig.backendExtends` and `tsconfig.frontendExtends`: the entry preset alone, or an array with `strictest.json` last |
| `templates/app/backend/src/standard/*`, `templates/app/backend/test/*`, `templates/idempotency`, `templates/web-push` (backend and `frontend/src/lib/web-push.ts`) | Bracket access for index-signature keys, `undefined` handled for index reads, optional properties left out instead of set to `undefined` |
| `templates/app/backend/src/standard/tools.ts`, `auth.ts` | `ToolInput` and the write-request header type accept `undefined` for their optional parts, so app-owned `ai-tools.ts` and `server.ts` compile |
| `templates/query/frontend/src/{lib/query.ts,level/level-model.ts}`, `templates/app/frontend/vite.config.ts.tmpl` | Same fixes |
| `packages/auth-client` 1.1.1 | Types only: optional properties accept `undefined`, so an Express `Request` is assignable to `meHandler` and the middleware (fixes `app.ts` and the sign-in test) |
| `scripts/test/templates.test.mjs` | The rendered tsconfig files for the flag off and on |
| `docs/engineering-handbook.md` | "Strictest TypeScript (opt-in per app)" |

## Verified

A clean plan-routine checkout with both tsconfig files extending the strictest preset and the changed template files copied in: the backend `tsc` (src and test) reports 0 errors; ESLint and Prettier are clean on the changed files. The compliance report already has the "Strict tsconfig" column (it reads the rendered files, so an extends array counts).

## Left for others

- The shared UI kit and its `lib/` files (`components/**`, `lib/{api,ai-chat,use-ai-chat,retry-keys}.ts`: about 80 frontend errors) live in design-system's `delivery/ui`; they are fixed in a design-system card and arrive with its next release. Until then an app's frontend does not compile under the flag.
- The user pushes the tag `auth-client/v1.1.1`; then `versions.json` is raised. Backend apps need it for `app.ts` and the sign-in test.
- No app is flipped here: lane-2 (plan-routine, dev-career-portfolio, money-ledger, cert-manager) and #581, #33, #585 (workout-memo, mock-trading, study-log) do it.
