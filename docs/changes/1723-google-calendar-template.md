# 1723. Google Calendar client as a central template

- Issue: https://github.com/sirloinbh/project-standards/issues/1723 (epic #1712)
- Branch: `feat/1723-google-calendar-template`

## What changed

- `templates/google-calendar/`: study-log's Google client, token cipher and sync plan, moved as they are. Three things became parameters: the calendar name in the "not found" message, the scopes (default unchanged), and the app's source names (a type parameter).
- New feature `googleCalendar` (`sync.config.json`, `registry/projects.schema.json`), on for study-log and home.
- [google-calendar.md](../google-calendar.md) and tests with a stand-in for Google.

## Decision

- study-log's stored tokens and event ids must stay valid, so the tests hold an id, a token and a state made by the old code.
- Timed events and the free/busy read are left to sirloinbh/home#32, their first user.

## Follow-up

- study-log: switch to the managed files and delete its own three, after its sync PR is merged.
- home gets the files only. sirloinbh/home#32 also waits for the Google OAuth client (#1724).

## Verification

- `backend-google-calendar.test.mjs` (12 tests), the sync snapshot, and the registry, templates, agents, knip and generated-docs tests, run one file at a time because this PC is short of memory. The check scripts (registry, docs, self, packages, workflows, secrets, links) pass. CI runs the full `npm run check`.
- study-log with the rendered files: typecheck under the strictest config, ESLint, Prettier, and its calendar unit tests (15) pass.
- No Google account or stored token was used.
