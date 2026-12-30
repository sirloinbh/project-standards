# #1949 Record the $100 target and the chosen jobs for Claude credit B

Sub-issue of #1715. On 2026-12-30 the owner chose seven Claude jobs for the apps and a target of $100 a month (sirloinbh/shared-ai#89). ADR-0036 still said 200 for credit B and asked to use it up.

## Change

| File | Content |
|---|---|
| `docs/adr/0038-credit-b-target-and-chosen-jobs.md` | The target, the rules for new jobs (fixed model, own cap, switch, first-week cost check) and the chosen jobs |
| `docs/adr/0036-two-claude-credits-split-and-paced.md` | Points to ADR-0038; decision 4 has 100 for B |
| `docs/adr/0019-claude-call-tracking-without-gateway.md` | Change log entry |
| `docs/design.md`, `docs/personal-assistant.md` | The credit rows follow ADR-0038 |

## Checks

- `npm run check:docs`
