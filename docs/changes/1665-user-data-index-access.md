# #1665 user-data template: index access for the count column

- Issue: sirloinbh/project-standards#1665
- Branch: `fix/1665-user-data-index-access`

## Changes — 2026-12-16

- `templates/user-data/backend/src/standard/user-data.ts`: `rows[0]?.n` becomes `rows[0]?.['n']` (3 places). The apps compile with `noPropertyAccessFromIndexSignature` (`tsconfig.check.json`), which refused the dot form (TS4111) and turned the sync PRs of study-log, life-journal, cert-manager and plan-routine red.
- The delivered file changes, so the next sync updates it in the apps that use `userData`.

## Verification

- `npm run check`.
