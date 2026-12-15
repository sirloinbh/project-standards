# #1600 Turn on `features.meSummary` for four apps

- Issue: https://github.com/sirloinbh/project-standards/issues/1600 (epic #1588)
- Branch: `feat/1600-me-summary-apps`

## Purpose

The standard `backend/src/standard/me-summary.ts` (#1653) is delivered only to apps with `features.meSummary`. study-log, life-journal, cert-manager and plan-routine have `features.userData` (every table scoped to its user), so they can answer `GET /api/me/summary`.

## Changes

- `registry/projects.json`: `features.meSummary: true` for the four apps (single-key edits).
- `scripts/test/fixtures/sync-snapshot.json`: one new `backend/src/standard/me-summary.ts` entry per app.

## Not done

- The `registerMeSummary` call in each app and its tests: app PRs after the sync PRs land.
- `ME_SUMMARY_TOKEN` (server `.env` and shared-auth config): user step, when #1601 is ready.
