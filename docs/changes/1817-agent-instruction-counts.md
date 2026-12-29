# 1817. Repo counts and deploy facts in the agent instructions

## What changed

- `AGENTS.md`, `README.md` and `.claude/rules/sync-and-deploy.md` no longer count or name the repos. They point to `sync.config.json` and the generated `docs/projects.md`.
- The rule file said that only workout-memo is deployed. It now says: merging main deploys to production in every app and service repo whose autodeploy timer is installed on the server, and how to list the timers.
- `npm run registry:check` (part of `check` and `check:docs`) fails when `AGENTS.md`, `CLAUDE.md`, `README.md` or a file in `.claude/rules/` states a number of apps that differs from the registry (`scripts/lib/app-count.mjs`).

Older documents under `docs/` still say "8 apps". Many are dated records or decisions about those apps, so the check does not read them.
