# #1720 Run scheduled development agents on the agents' Claude credit

Sub-issue of #1715. ADR-0036 gives credit A (`Quantified ESG`, Actions secret `ANTHROPIC_API_KEY_AGENTS`) to development agents. This change adds the first one: a daily repo audit by a Claude Managed Agent.

## Research: Managed Agents or the Agent SDK

| | Managed Agents (chosen) | Agent SDK in a GitHub Actions job |
|---|---|---|
| Dependency in this repo | None: plain `fetch` to `/v1/agents`, `/v1/environments`, `/v1/sessions` | A new npm package, which needs the owner's OK under docs/dependency-policy.md |
| Where the code runs | An Anthropic cloud sandbox with the repo mounted read-only (public repos need no token) | The Actions runner, with its own checkout |
| Cost control | A hard `budget` per session (`type: limit`, whole US cents) and `usage.list_cost` on every session | Only what the script counts |
| Credit A covers it | Yes | Yes |

A probe on 2026-12-22 (Haiku 5.5, `sirloinbh/file-control`) confirmed the flow: create an environment and an agent once, create a session with a `github_repository` resource, send a `user.message`, poll the events until `session.status_idle` with `end_turn`, read the `agent.message` text, and archive the session. The session object carries `usage` (tokens, `list_cost`).

## Change

| File | Content |
|---|---|
| `scripts/agent-audit.mjs` | Rotation over the `sync.config.json` targets, the pace of ADR-0036 from the audit agent's sessions this cycle (no ledger needed), one session per repo with a cost cap, findings from a fenced JSON block, de-duplication against open issue titles, issues filed with the sync App under one "agent audit" epic per repo |
| `.github/workflows/agent-audit.yml` | Daily at 03:00 KST and on demand (`repo`, `dry_run`); skipped without the App |
| `scripts/test/agent-audit.test.mjs` | Cost, cycle, levels and plan, rotation, parsing, de-duplication, issue body |

## Pace and plan

| Level | Model | Repos per run | Cap per session |
|---|---|---|---|
| high | Fable 5.2 | 3 | $20 |
| normal | Opus 5.5 | 2 | $12 |
| low | Sonnet 5.5 | 1 | $5 |
| stop | none | 0 | |

Budget and cycle day come from the repository variables `AGENT_CREDIT_BUDGET_USD` (default 200) and `AGENT_CREDIT_CYCLE_DAY` (default 1).

## Choices made without asking

- Issues are filed with the existing sync App, which already has Issues read and write on every target (docs/github-app.md). Its permissions are unchanged.
- The weekly backlog agent (draft PRs) is split into #1738, because pushing branches needs a write token that the owner has to create.
- At most 5 findings per repo; the severity maps to P1, P2 or P3. Each issue says the agent can be wrong.

## Checks

- `node --test scripts/test/agent-audit.test.mjs`: 7 tests pass.
- A dry run against `sirloinbh/file-control` with credit A on 2026-12-22: level high, Fable 5.2, 5 findings, list cost $5.31, session archived.
- `npm run check`

## Fix - 2026-12-30: the spend counter missed the audited repos

- **Problem:** the runs of 2026-12-26 and 2026-12-27 both logged "spent $0.68 of $200", although three repos were audited in between. The level stayed `high` (Fable 5.2, 3 repos) whatever was spent.
- **Cause:** each session is archived when its repo is done, and [List sessions](https://platform.claude.com/docs/en/api/beta/sessions/list) leaves archived sessions out unless `include_archived=true` is sent.
- **Fix:** `spentThisCycle` sends `include_archived=true`. A test with a fake API that hides archived sessions by default gives $0.68 without the fix and the full $9.68 with it.
- **Not checked:** the real spend of this cycle, because that needs the agents' key. The workflow is still disabled; turning it on again is the owner's decision. The first run after that logs the corrected number.
