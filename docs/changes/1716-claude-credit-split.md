# #1716 Record how the two Claude API credits are split and paced

Sub-issue of #1715. On 2026-12-22 the owner asked to spend both monthly Claude API credits steadily, and chose credit A (`Quantified ESG`) for development agents and credit B (the personal organization) for app features. This change records that decision and the pacing rule before the jobs that follow it (#1718, #1720).

## Change

| File | Content |
|---|---|
| `docs/adr/0036-two-claude-credits-split-and-paced.md` | The split, the key locations, no payment method, the pacing rule with a 10% reserve, the cycle settings, and Claude in every report |
| `docs/adr/0010-claude-api-key-ssm.md`, `docs/adr/0019-claude-call-tracking-without-gateway.md` | Change log entries that point to ADR-0036 |
| `docs/adr/0035-home-as-personal-assistant.md`, `docs/personal-assistant.md` | The daily brief gets a Claude summary; the open point on Claude cost now follows ADR-0036 |
| `docs/user-steps.md` | Item 10 names both credits |
| `docs/design.md` | A "Claude API credits" row in the key decisions |

## Facts used

- The credits seen in the personal organization's Console Billing page and the key placement come from #1717 (done the same day).
- The credit terms come from the Claude docs page "API credits for Max, Ultra, and Team plans".

## Choices made without asking

- The reserve is 10% of the cycle budget.
- Cycle settings are environment values (`CLAUDE_CREDIT_BUDGET_USD`, `CLAUDE_CREDIT_CYCLE_DAY`). Cycle A uses the 1st until the owner gives the company account's date.

## Checks

- `npm run check:docs`
