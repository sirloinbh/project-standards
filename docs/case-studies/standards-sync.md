# Case study: one set of standards for many repos

How a single central repo keeps 17 other repos on the same configuration, and what that cost and bought.

## The problem

Eight web apps (React, Express, PostgreSQL) started as copies of one another. Every shared fix, such as an ESLint rule, a CI step or a security header, had to be repeated by hand in each repo, and the copies drifted. Later came shared services, an infrastructure repo and two small utilities that needed only part of the standards.

## Options considered

| Option | Why not (alone) |
|---|---|
| A monorepo | The apps deploy and release on their own, and each has its own history and issues |
| Shared npm packages only | Packages cannot ship files that must exist in the repo: `AGENTS.md`, skills, workflows, issue templates |
| Renovate or Dependabot for config | They bump versions but cannot deliver files or keep them identical |
| Template sync only | Config such as ESLint rules is better loaded with `extends` than copied |

## Decision

Two channels, one record ([ADR-0001](../adr/0001-a-b-distribution-roles.md)):

- Configs that can be loaded are packages (`@sirloinbh/eslint-config`, `prettier-config`, `tsconfig`, `design-tokens`).
- Everything that must exist as a file is delivered by a sync PR that a GitHub App opens in each repo ([ADR-0002](../adr/0002-github-app-for-sync.md): short-lived installation tokens, no personal token).
- `.standards/manifest.json` in each repo records the central commit, the hash of every managed file and the package versions, so `standards-check` fails when a managed file is edited by hand.

Later decisions refined it:

- [ADR-0029](../adr/0029-standards-delivery-per-repo-group.md): each repo group gets only what fits it (an `app`, `service`, `infra`, `design-system` or `utility` profile), and the rule for `templates/common/` is that a file belongs there only if it is correct in a repo with no Node code and no deploy.
- [ADR-0030](../adr/0030-sync-prs-merge-themselves.md): in four repos where merging deploys nothing, the sync PR merges itself after green CI. In the apps and `shared-ai` it does not, because a merge there can deploy.
- Sync runs in waves, and a red sync PR holds back the later waves, so a bad central change is stopped at the first repos instead of reaching all of them.

## Results

Numbers from the daily report [metrics.md](../metrics.md) (2026-12-03) and the registry:

- 17 sync targets in 5 profiles; more than 30 ADRs and about 550 change records document why each rule exists.
- The 8 original apps merged 1,922 PRs between them, 1,527 of them in the last 30 days, with a median CI time of 3 to 7 minutes on main.
- A central change reaches every app as one reviewable PR each; the compliance report shows which repo is on which central commit, and which sync PRs are open or red.

## What went wrong, and what was learned

- A new Web Push template file reached the apps unformatted, and the knip-strict check flagged it as unused before any app wired it in; both sync PRs went red in several apps at once. The fixes were central (format the template, ignore the file in the synced `knip.json` until it is used), which is the point of the design: one fix, delivered by the next sync. A scaffold CI step now runs Prettier on a fresh scaffold, so the same class of problem fails before it ships (#1426, #1434, #1437).
- The wave gate paid off in the same incident: the red wave 2 PRs kept the third wave from receiving the broken file.
