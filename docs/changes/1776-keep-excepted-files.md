# 1776. Sync keeps files registered in allowedDifferences

- A managed file that is newly registered in `allowedDifferences` stays in the app repo. Before, the next sync PR deleted it when nobody had edited it, which is the normal state when following the README. The PR body now lists it as owned by the project.
- A section-managed file (`.gitignore` and similar) that leaves the standard is deleted only when nothing follows the `# --- project ---` line. Otherwise it stays and the PR asks what to do with it.
- Files: `scripts/lib/sync-pr.mjs`, two tests in `scripts/test/sync-pr.test.mjs`, `README.md`, `docs/design.md`.
