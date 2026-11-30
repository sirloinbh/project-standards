# #1271 A scaffolded app passes its own CI on the first commit

## Why

mock-trading is the first app made with `scripts/scaffold.mjs`. Its first CI run and its first sync PR (mock-trading#14) failed in two jobs, and a red sync wave holds the later waves (shared-aws-infrastructure, shared-auth, shared-ai):

- `ci / e2e`: `e2e/overview.spec.ts` still expected the old Korean status text "서버 정상", while the page says "Server connected".
- `ci / verify` (knip):
  - `scripts/test/claude-skills.test.mjs` and `scripts/test/contract.test.mjs` were unused files, because no script ran them.
  - `concurrently` and the root `@sirloinbh/tsconfig` were unused devDependencies. No `dev` script used `concurrently`, and only the workspaces extend `@sirloinbh/tsconfig`.
  - `routes/shared.ts` re-exported `HttpError`, `parseId`, `sendError` and `serviceDate`, which the starter app does not use.

## Changes

| File | Change |
|---|---|
| `scaffold/app/package.json.tmpl` | Adds the `dev` and `test:skills` scripts the other apps have. `contract:check` also runs `scripts/test/contract.test.mjs`, and `check` runs `test:skills`. Removes the root `@sirloinbh/tsconfig`; `backend/` and `frontend/` keep theirs |
| `scaffold/app/e2e/overview.spec.ts` | Expects "Server connected" |
| `scaffold/app/backend/src/routes/shared.ts` | Re-exports only `createErrorHandler`, `notFound` and `requestLog`. A comment says to add the other helpers with the first route that needs them |
| `scripts/test/scaffold.test.mjs` | A test for each of the points above |

mock-trading's own copies of these files are project-owned, so the same change goes in through a mock-trading PR.

## Tests

- `node --test scripts/test/scaffold.test.mjs`: the new test fails without the scaffold change and passes with it.
- `npm run check`: 734 pass and 1 fails, "without features.contract the scaffold ... passes standards-check". It fails the same way on unchanged `main` on this macOS machine, so it is a local problem and not this change; CI runs on Linux. The remaining check steps (`registry:check` through `links:check`) pass.
- In a mock-trading checkout with the same edits: `knip` exits 0 (configuration hints only), and `format:check`, `lint`, `contract:check`, `skills:check`, `test:skills`, `typecheck`, `build` and the frontend tests (389 pass) all pass. The backend tests and e2e need the CI database.
