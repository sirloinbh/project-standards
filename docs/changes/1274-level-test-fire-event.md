# #1274 Use only Testing Library React in the managed Level page test

## Why

The wave 2 sync PRs of #1268 failed `verify` in 6 apps with `Cannot find module '@testing-library/user-event'` in `src/level/level-page.test.tsx` (study-log#530, health-log#412, life-journal#292, money-ledger#416, cert-manager#263, plan-routine#387). Only workout-memo lists that package, and the #1268 checks ran in a workout-memo worktree.

## Changes

| File | Change |
|---|---|
| `templates/query/frontend/src/level/level-page.test.tsx` | `fireEvent` from `@testing-library/react` instead of `userEvent`; a comment says why |

## Tests

- In a study-log worktree on its sync branch (no `@testing-library/user-event`): frontend `typecheck`, ESLint, Prettier, and `vitest run src/level` (4 pass); backend `typecheck` and `standard-level.test.ts` with PostgreSQL 17 (8 pass).
- Central `npm test`: 728 pass, 1 fail (the scaffold contract test, which also fails on a clean `main` on this Mac; CI passes it).
