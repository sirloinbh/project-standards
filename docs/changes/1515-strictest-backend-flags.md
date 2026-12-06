# #1515 Turn on the strictest tsconfig preset for the backend of four apps

## Why

Part 2 of plan-routine#407, dev-career-portfolio#361, money-ledger#451 and cert-manager#284. The app-owned code of the four apps compiles under `@sirloinbh/tsconfig/strictest.json` (plan-routine#466, dev-career-portfolio#425, money-ledger#506, cert-manager#330). The managed backend files are strictest-clean (#1507) and the flag accepts `"backend"` (#1514).

## Changes

| File | Change |
|---|---|
| `registry/projects.json` | `features.strictestTsconfig: "backend"` for plan-routine, dev-career-portfolio, money-ledger and cert-manager |

## After the merge

`sync.yml` opens a sync PR in each app that changes only `backend/tsconfig.json`; the compliance column shows `△ 1/2` for them. The frontend flip (`true`) waits for design-system#250 in a release and the pin.

## Verified

- `npm run check`.
