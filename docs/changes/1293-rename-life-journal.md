# #1293 Rename the life-journal app to Life Journal

- Issue: [#1293](https://github.com/sirloinbh/project-standards/issues/1293)
- Branch: `chore/1293-rename-life-journal`

## Changes — 2026-11-30

User decision (2026-11-30): the app is "Life Journal", not "Reviews & Diary", because the diary was removed from life-journal (#274).

- `registry/projects.json`: slot 4 `title` and `displayName` are "Life Journal".
- `docs/projects.md`: regenerated with `npm run docs`.
- Not changed: slot 4 `summary`, `tagline` and `domain`, which still mention the diary. The decision covers the name only.

Downstream, life-journal receives the new name through the sync (its managed files: `std-*` skills, `AGENTS.md`, `deploy/*.service`, `manifest.webmanifest`, `offline.html`, `lib/apps.ts`). The non-managed files are renamed in a life-journal PR.

## Verification

See the PR.
