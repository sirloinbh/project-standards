# home#30 Turn on the per-user data pattern for home

- Issue: https://github.com/sirloinbh/home/issues/30 (parent: https://github.com/sirloinbh/project-standards/issues/1712)
- Branch: `chore/30-home-user-data`

## Changes

- `registry/projects.json`: `features.userData: true` for home, so the next sync PR delivers `backend/src/standard/user-data.ts` (templates/user-data, #1350).
- `scripts/test/fixtures/sync-snapshot.json`: home receives that one file.

## Not done

- No table changes here. home adds the assistant tables and the cross-user tests in its own PR.
