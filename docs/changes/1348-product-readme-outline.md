# #1348 The product README outline in the app template

## Why

App READMEs opened with Node versions or the agent procedure and had no images (#1303). A visitor should learn what the app is first.

## Changes

| File | Change |
|---|---|
| `scaffold/app/README.md` | New apps start with the product outline: what and why, screenshots, demo, features, architecture, technical highlights, run |
| `templates/app/CONTRIBUTING.md.tmpl` | New managed file: development baseline, command table, ports, repo layout, a link to the agent procedure, docs links (moved out of the README) |
| `templates/app/.prettierignore.tmpl` | `CONTRIBUTING.md` joins the managed files Prettier skips |
| `docs/conventions/readme.md`, `README.md` | The outline and who owns what |
| `scripts/test/scaffold.test.mjs`, `scripts/test/fixtures/sync-snapshot.json` | Tests and the delivered file list |

## Decision

`README.md` stays project-owned (a managed README would overwrite the 8 app READMEs on the next sync). The coordinator was asked on 2026-12-03; the alternative is a section-managed README.

## Tests

`npm run check`: 757 pass, 0 fail.
