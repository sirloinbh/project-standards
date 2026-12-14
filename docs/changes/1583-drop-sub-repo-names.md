# #1583 Drop the deleted sub-repo names from the registry

## Why

ADR-0022 dropped the git subtree sub-repos. On 2026-12-14 the user deleted the remaining 24 `*-frontend`, `*-backend` and `*-db` repos on GitHub, together with other unused repos. The registry still required the three names for every app, including names that never existed (`mock-trading-*`, `news-digest-*`, `home-*`, `job-hunt-*`).

## Changes

| File | Change |
|---|---|
| `registry/projects.schema.json` | `repos` requires and allows only `umbrella` |
| `registry/projects.json` | The three sub-repo names are removed from all 12 projects |
| `docs/design.md` | The registry example shows only `umbrella` |
| `scripts/test/registry.test.mjs` | The duplicate-repository case uses a duplicate `umbrella` |
| `scripts/test/scaffold.test.mjs` | The sample project has only `umbrella` |

Nothing reads the removed fields: scripts use `repos.umbrella` only, and the duplicate check iterates whatever `repos` holds.

## Tests

- `npm run check`: see the PR.
