# Case study: working with coding agents on a portfolio of repos

How one person keeps eighteen repos moving with coding agents, and which rules keep that safe.

## The problem

Most commits in these repos are co-authored with an agent. Waiting for the owner to review and merge every PR stalled each worktree, while the checks the owner repeated (tests, formatting, the PR template) were ones an agent can run. But the repos include production deploys, shared infrastructure and secrets, so "let the agent do everything" was not acceptable.

## Decision ([ADR-0016](../adr/0016-agent-reviews-and-merges-own-prs.md))

The agent reviews its own PR one or two times against a written review standard (`std-code-review`: design, behavior, tests, security, in a fixed order, comments labelled so the author knows what blocks), fixes findings on the same branch, files a new issue for any big problem outside the PR, and merges with a merge commit once CI is green. Guards that stay:

- Required checks green on the final head; no force-push; no direct push to `main`.
- An item under "Check before merging" that needs the owner's decision means the agent asks and does not merge.
- Merging is not applying: `terraform apply` and other real AWS or production changes still need the owner's OK.

## The supporting system

- **Shared instructions and skills.** `AGENTS.md` and the `std-*` skills (backlog, git writing, code review, session notes, communication) are delivered to every repo by the standards sync (see [standards-sync.md](standards-sync.md)), so every agent in every repo follows the same procedure.
- **Guardrails in code, not in prose.** Agents may run `npm ci` and `npm install --ignore-scripts` but not update, remove or `npx` packages: a deny list plus a hook that parses the command, with tests that check every blocked word ([agent-guardrails.md](../agent-guardrails.md)). The reason is the ongoing npm supply-chain attacks.
- **Small issue cards with a parent epic.** Work is registered as small issues with a priority and area label and linked under an epic; the compliance report flags work issues without one.
- **Lanes.** For a larger backlog, several agents run in parallel in separate worktrees ("lanes"), each with owned paths and the same issue-to-merge loop, while one coordinator session only relays choices and batches the steps only the owner can do. Shared files have written conflict rules, and a lock serializes heavy jobs on a 16 GB machine.
- **Notes in files, not chat.** Progress and decisions live in `docs/daily/` and change records (`docs/changes/`, about 550 of them), so a new session starts from the repo.

## Results

From the daily report [metrics.md](../metrics.md) (2026-12-03): the eight apps merged 1,922 PRs in total, 1,527 of them in the last 30 days; the standards repo and its shared packages, services and utilities merged several hundred more. Every merged PR has a template-shaped description, a change record and a check run.

## What was learned

- Guardrails that fail loudly (a hook that blocks, a check that goes red) worked; rules that only said "please do not" did not.
- A review standard with a fixed order and labelled comments made self-review useful instead of ceremonial.
- A cheap, central fix beat many local ones: when a template shipped a formatting problem to several apps, the fix was one PR here and the next sync, not eight hand edits.
- Limits: the agent cannot judge product decisions or spend money; those are routed to the owner as explicit choices.
