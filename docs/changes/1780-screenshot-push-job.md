# Screenshots are pushed by a job that installs nothing (#1780)

The weekly screenshots workflow ran the app, its packages and Playwright in the job that also held a `contents: write` token.

| File | Change |
|---|---|
| `.github/workflows/reusable-app-screenshots.yml` | `shoot` has `contents: read` and no stored credential, and uploads `docs/screenshots/` as an artifact. A new `push` job installs nothing, copies only PNG files from it, commits and pushes |
| `versions.json` | `actions/download-artifact` added, pinned to a commit |
| `scripts/test/screenshots-workflow.test.mjs` | Job permissions, and the commit script run against a temporary repo |
| `docs/screenshots.md` | Describes the three jobs |

The apps with `features.screenshots` get the new commit SHA in `.github/workflows/screenshots.yml` with the next sync PR. The caller's permissions do not change.
