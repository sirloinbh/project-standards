# #1304 README screenshots from the e2e run

## Why

No product README had an image, and hand-made screenshots go stale after every UI change.

## Changes

| File | Change |
|---|---|
| `templates/screenshots/e2e/readme-screenshots.spec.ts` | Managed spec: seed, then desktop and phone, light and dark screenshots of the screens in the app's config. Opt-in by env var, refuses a database that is not `*_test` |
| `templates/screenshots/.github/workflows/screenshots.yml.tmpl` | Weekly and on-demand caller of the reusable workflow |
| `.github/workflows/reusable-app-screenshots.yml` | Playwright container job with a fresh seeded Postgres, commit to `chore/readme-screenshots`, then a PR job |
| `sync.config.json` | `featureTemplates.screenshots` for the `app` profile (coordinator approved) |
| `registry/projects.schema.json` | Optional `features.screenshots` (off when missing) |
| `docs/screenshots.md` | How it works and how to turn it on |

## Notes

- Privacy: the workflow runs on a fresh CI Postgres and the spec refuses any database not named `*_test`, so a screenshot can show only the app's fake `seed` data.
- Permissions: the PR is opened with `GITHUB_TOKEN` (contents and pull-requests write, only in this workflow). It needs the repo setting "Allow GitHub Actions to create and approve pull requests", a user step per repo. Nothing in the App's permissions changes.
- Not done: the short GIF (see docs/screenshots.md).

## Pilot: workout-memo

- The spec's config gets an optional `open(page, path)`, so an app whose e2e suite already has fixed fixtures (mocked API routes, fixed clock) opens its screens through them. workout-memo does, and needs no database seed: its screenshots show the same fake data as its visual tests.
- `registry/projects.json`: `features.screenshots: true` for workout-memo. The next sync PR adds `e2e/readme-screenshots.spec.ts` and `.github/workflows/screenshots.yml` (snapshot updated).

## Knip

The spec loads the app's `e2e/readme-screenshots.config.ts` by a computed path, so knip reported the config as an unused file in workout-memo. `kitKnipIgnores` (scripts/lib/sync-plan.mjs) now adds that path to the synced `knip.json` of every app that receives `templates/screenshots/`.
