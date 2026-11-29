# #1262 Deliver @sirloinbh/goal-levels to the apps

## Why

The user pushed `goal-levels/v1.0.0` on 2026-11-29 and `publish.yml` published 1.0.0 (#1261). Apps get a shared package only once `versions.json` pins it and the app templates list it. The Level menu in each app (#1257) needs it installed first.

## Changes

| File | Change |
|---|---|
| `versions.json` | `@sirloinbh/goal-levels` 1.0.0 (own package: provenance instead of the 14-day rule, ADR-0004) |
| `sync.config.json` | `@sirloinbh/goal-levels` in the `app` profile `packages`, so the manifest and `standards:check` expect it installed |
| `templates/index.json` | `dependencies.@sirloinbh/goal-levels` in the managed fields of `frontend/package.json` and `backend/package.json`, like auth-client |
| `templates/app/knip.json` | `@sirloinbh/goal-levels` in `ignoreDependencies`, because no app imports it until its Level menu is built (#1257) |
| `docs/versions.md`, `docs/design.md` | Regenerated version table; the package row says where it is used |
| `scripts/test/templates.test.mjs`, `scripts/test/sync.test.mjs`, `scripts/test/standards-check.test.mjs` | Expect the new field and manifest entry; the fake app lists the package |

## Rollout

- The sync PRs add the dependency to each app's package files. The root `package-lock.json` must then be regenerated, so the agent adds one lockfile commit to each sync PR with `npm install --ignore-scripts` (design.md 4.3 step 4, AGENTS.md on direct commits to sync PRs).
- The package and the profile entry ship together: `standards:check` only sees the package after that lockfile commit, and each sync PR's CI runs `npm ci` on it before the merge.
- The `knip.json` entry is removed in #1257 once the apps import the package.

## Tests

- `npm test`: 728 pass, 1 fail. The failure is the scaffold contract test, which also fails on a clean `main` on this Mac; CI passes it.
- The other `npm run check` steps (registry, docs, self, packages, workflows, secrets, links): all pass.
