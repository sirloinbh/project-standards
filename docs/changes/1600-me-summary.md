# #1600 Standard `GET /api/me/summary` for the account center

- Issue: https://github.com/sirloinbh/project-standards/issues/1600 (epic #1588)
- Branch: `feat/1600-me-summary`

## Changes

- `templates/me-summary/backend/src/standard/me-summary.ts`: `registerMeSummary`, the two handlers (the signed-in user's own summary, and a service-token route `/internal/users/:userId/summary` for shared-auth), `readSummary` (counts and last activity per listed table, in one read-only transaction with `app.user_id` set), `checkTables`, and the `MeSummary` contract type. Types only from `express`, no package added.
- `sync.config.json` (`featureTemplates.meSummary`), `registry/projects.schema.json` (`features.meSummary`): the file is synced only to apps that turn the feature on. It needs `features.userData`.
- `docs/me-summary.md`, `docs/directory-rules.md`.
- `scripts/test/backend-me-summary.test.mjs`: eight tests against a fake pool: counts only, one user, read-only transaction, identifier checks, 401 and token checks, and the route registration.

## Not done

- No app adopts it yet; each app adds one `registerMeSummary` call after its per-user data PR (#1321) is merged. `ME_SUMMARY_TOKEN` (one per app, shared with shared-auth) is a user step; until set, the service route does not exist and #1601 cannot read it.
