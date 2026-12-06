# #1327 Per-user settings: the shared table and API pattern

- Issue: https://github.com/sirloinbh/project-standards/issues/1327
- Branch: `feat/1327-user-settings`

## Changes

- `templates/user-settings/backend/src/standard/user-settings.ts`: the `user_settings` table SQL, validation (IANA time zone, kg or lb, 3-letter currency), read and save, and GET and PUT handlers. Defaults are the owner's values, so nothing changes for an existing user. Types only, no package.
- `sync.config.json` (`featureTemplates.userSettings`), `registry/projects.schema.json` (`features.userSettings`), `docs/user-settings.md`, `docs/directory-rules.md`.
- `scripts/test/backend-user-settings.test.mjs`.

## Not done

- Empty-state guides per app and adoption tracking, the other two tasks of #1327: app work after #1321. The issue stays open.
- No app turns the feature on yet, so no downstream sync PR changes.
