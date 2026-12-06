# #1350 Per-user data pattern: user_id migration, row-level security and a cross-user test

- Issue: https://github.com/sirloinbh/project-standards/issues/1350
- Branch: `docs/1350-per-user-data`

## Changes

- `templates/user-data/backend/src/standard/user-data.ts`: `userDataSql` (the migration recipe), `withUser` (sets `app.user_id` per transaction), `userIdOf`, and `crossUserProblems` (the shared cross-user test). Types only, no package.
- `sync.config.json` (`featureTemplates.userData`), `registry/projects.schema.json` (`features.userData`): the file is synced only to apps that turn the feature on. No app turns it on yet, so no sync PR changes today; it waits for the shared sign-in (#1320).
- `docs/user-data.md`, `docs/directory-rules.md`, and an amendment to ADR-0015.
- `scripts/test/backend-user-data.test.mjs`: the four functions against a fake pool that follows the policy, including a leaky table that must be reported.

## Not done

- No app adopts it yet (blocked by #1320). The test runs on a fake pool here; each app runs it on its own test Postgres when it adopts the pattern.
