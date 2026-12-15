# #1613 Security baseline per app in the compliance report

- Issue: sirloinbh/project-standards#1613 (epic #1589, ADR-0033)
- Branch: `feat/1613-security-baseline`

## Changes — 2026-12-15

- New `scripts/lib/security-baseline.mjs`: for each app repo it reads, from files only, whether the sign-in guard is mounted on `/api` before any other `/api` route (`backend/src/app.ts`), whether `frontend/nginx.conf` sends the managed CSP, whether every table with a `user_id` has row-level security enabled (`database/migrations/*.sql`, followed in order through create, add column, enable and drop), and whether a cross-user test that uses `crossUserProblems` exists ([user-data.md](../user-data.md)).
- `scripts/lib/compliance.mjs` adds a `## Security baseline` table to the compliance report: one row per app, `✓`, `✗` (a launch blocker) or `—` (not readable here). An app with no row-level security at all shows `✗ none`; a partly covered app shows `✗ 1/2 user tables`.
- `scripts/compliance.mjs` hands the file list to `repoStatus` and fetches the files the baseline needs.
- Tests: `scripts/test/security-baseline.test.mjs`.
- A shared table (no `user_id`) is left out on purpose (user-data.md rule 5). The CSP check needs the nginx file from #1633 to have reached the app by sync.

## Verification

- `npm run check`.
