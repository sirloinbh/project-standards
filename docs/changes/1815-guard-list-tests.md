# 1815. Tests for the deny list and the Codex rules again

## What changed

`scripts/test/agent-guardrails.test.mjs` was removed together with `tools/agents` (#708), so nothing checked `permissions.deny` or `.codex/rules/*.rules`, which are synced to every repo. The test is back, updated for `npm install` being allowed (#629):

- The deny list has exactly the blocked npm commands and aliases, `npm audit fix` and the other package managers, the same for Bash and PowerShell.
- The Codex rules forbid the same commands. Their list of short and camelCase forms is compared with npm 11.19.0's command table, in both directions.
- Both refuse a force push and a push to main, and both run the local branch commands without asking.

The test now decides sample commands with the Codex rules itself, so it also covers Codex in CI, where the Codex CLI is not installed.

Checked by taking lines out: a missing deny line, a missing pair of lines, a changed push-to-main rule and a missing short form each fail the test.

`docs/agent-guardrails.md` no longer lists `npm install` as blocked. The lists themselves were right and did not change.
