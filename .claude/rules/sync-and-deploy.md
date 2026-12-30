---
paths:
  - "sync.config.json"
  - "versions.json"
  - "packages/**"
  - ".github/workflows/**"
  - "scripts/sync.mjs"
  - "scripts/compliance.mjs"
  - "scripts/lib/sync-*.mjs"
  - "scripts/lib/compliance.mjs"
---

# Sync and deploy (project-standards)

- **Sync:** when the central main is merged, `sync.yml` opens or updates a sync PR (`chore/standards-sync-*`) in every target of `sync.config.json` that is not `enabled: false`. It is skipped when the GitHub App variable (`SYNC_APP_ID`) is missing. Pausing or enabling a target needs user approval. Targets sync in waves (`wave` in `sync.config.json`, #1055): wave 1 is the canary, the next wave starts only when the wave's sync PRs are green, a failed wave leaves later repos held on their current central commit, and `workflow_dispatch` with `all_waves` skips the waiting. Changing a target's wave is a config change reviewed like any other. Targets with `autoMergeSync: true` (shared-auth, shared-aws-infrastructure, file-control, develop-skill) have their sync PR merged by `sync.mjs` after green CI (ADR-0030, #1105); `lib/sync-merge.mjs` skips it on a hand-added commit, a "Check before merging" item, or red or unreadable CI. Adding or removing the opt-in is a config change that needs the user's OK.
- **Downstream diff comment (#1056):** `ci.yml` job `downstream-diff` runs `scripts/downstream-diff.mjs` on pull requests from this repo (not forks): it compares `sync.mjs --dry-run` of the base and the head and keeps one PR comment (marker `<!-- downstream-diff -->`) listing the repos and files that would be added, changed or no longer managed. A line "CI pin moves in: ..." names the repos that call a shared workflow the PR changes (#1814). Read it when reviewing a central PR. It is the only job with `pull-requests: write`.
- **Shared packages:** released only by pushing a tag (`<package>/v<version>`, `publish.yml`). The tag push is a user step. After a release, the agent opens the PR that raises the package version in `versions.json`.
- **Compliance:** `compliance.yml` collects downstream repo status every day and opens a PR that updates `docs/compliance.md` and `docs/env-matrix.md`. It is skipped without the App variable.
- **App deploy:** **merging main deploys to production in every app and service repo whose autodeploy timer is installed on the server** (pull-based: the server deploys the commit once its CI is green). Treat every app and service as deployed unless you checked: `systemctl list-timers '*-autodeploy.timer'` on the server lists the installed timers. On the first deploy, the server's `/opt/<app>/.env` needs `NODE_AUTH_TOKEN` (read:packages) so the Docker build can fetch shared packages. The agent merges downstream sync PRs after review and green CI (#591).
