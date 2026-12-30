# 0036. Two Claude API credits: one for development agents, one for app features, both paced to be used up

- Status: Accepted (issue #1716, parent #1715; owner decisions 2026-12-22)
- Date: 2026-12-22
- Amends: [ADR-0010](0010-claude-api-key-ssm.md) (one key), [ADR-0019](0019-claude-call-tracking-without-gateway.md) (shared-ai's own key and budget), [ADR-0035](0035-home-as-personal-assistant.md) (no Claude in the daily brief).
- Amended by: [ADR-0038](0038-credit-b-target-and-chosen-jobs.md) (2026-12-30): credit B has a target of $100 and does not have to be used up (decisions 3 and 4).

## Context

- The owner has two Claude subscriptions. Each one comes with a monthly API credit for the Claude API, Managed Agents, the Agent SDK, the Batch API and the Console Playground. The credit does not cover Claude Code, and unused credit expires at the end of each billing cycle with no rollover ([API credits for subscribers](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers)).
- Until 2026-12-22 only one credit was used, in the Console organization `Quantified ESG`. study-log, health-log and shared-ai called Claude a few times a week, so most of the credit expired unused. ADR-0019 and ADR-0035 kept Claude cost as low as possible on purpose.
- On 2026-12-22 the owner asked to spend both credits steadily, every day, week and month, on useful work (#1715).
- Facts checked on 2026-12-22 (#1717):
  - Credit B (the personal account's individual organization) shows two promotional credits: Max $100.00, expiring 2027-01-10 19:12 KST, and Ultra $132.32 (prorated after the upgrade), expiring 2027-01-20 19:39 KST. From then on the Ultra plan grants $200 each cycle, so cycle B ends on the 20th.
  - Credit A (`Quantified ESG`, the company account) is managed in that account's Console, which this project cannot reach. Its balance and cycle date are not recorded yet; the owner reads them there.
  - The date 2027-12-31 on both keys is the API key expiry set in the Console, not a credit expiry.

## Decision

1. **Each credit has one use.**

   | Credit | Console organization | Pays for | Key location |
   |---|---|---|---|
   | A | `Quantified ESG` (company account) | Development agents: scheduled repo audits, backlog agents (#1720) | Actions secret `ANTHROPIC_API_KEY_AGENTS` in sirloinbh/project-standards. Never on the server |
   | B | Individual organization of the personal account | App features: study-log, health-log, shared-ai (AI shell, reviews, scheduled insights #1718) | SSM `/sirloinbh/shared/anthropic-api-key` and `/sirloinbh/shared-ai/anthropic-api-key`, both holding the credit-B key |

   A key never pays for the other use. If one credit runs out early, its work stops until the next grant. It does not move to the other key.
2. **No payment method and no auto-reload** in either organization. When a credit is empty, requests fail with "credit balance is too low" until the next grant, and nothing is billed.
3. **Spend is paced so that each credit is nearly used up at the end of its cycle.** Every scheduled consumer computes a pace from three values: the spend so far in this cycle, the cycle end, and a reserve:
   - target spend per day = (cycle budget × 90% − spend so far) / days left in the cycle
   - The 10% reserve is for interactive use (the AI shell, study-log translations) and for calls that the scheduled jobs cannot see.
   - Below the target, jobs move up a level: a larger model, more history, more items. Above it, they move down. With nothing left to spend, the optional jobs stop and interactive use keeps the reserve.
   - Spend comes from the jobs' own records: shared-ai's `ai_usage` for B, and the `usage` field of each response for A. Cost uses a price table kept in config. The Console Cost page stays the bill (ADR-0019).
4. **Cycle dates are settings, not secrets.** `CLAUDE_CREDIT_BUDGET_USD` and `CLAUDE_CREDIT_CYCLE_DAY` (day of the month the credit renews, Asia/Seoul) per consumer. B: 100 (the target of ADR-0038; 200 until 2026-12-30) and 20. A: 200 and the day the owner reads from the company Console (until then the 1st).
5. **Claude is used in every report**, including the daily brief (this replaces ADR-0035 decision 5 and its "Claude in every report" row). The template figures stay the source of truth; the Claude text is added on top.
6. **Audit security findings are not published** (sirloinbh/shared-security#87). Most audited repos and the workflow log of this repo are public. A finding of type security, or of a type the script does not know, is filed as an issue in the private sirloinbh/shared-security repo. The public log and job summary show only how many there were. If that filing fails, they are filed nowhere: the run fails and the finding is read in the Claude Console session.

## Options not taken

| Option | Why not |
|---|---|
| Use both keys for everything, falling back from one to the other | Total spend is the same, but cost per use cannot be read in the Console. A runaway job would also drain both credits |
| A for app features, B for agents | The owner chose the opposite on 2026-12-22. B lives in the personal account, which owns the apps |
| Buy credits or turn on auto-reload | The goal is to spend the included credit, not to pay more |
| A fixed daily quota instead of a pace | Days with no work leave credit unused at the end of the cycle. A pace catches up |
| Read the remaining credit from the Admin API | The Admin API needs an organization admin key, which an individual organization cannot create. The company account is managed outside this project |

## Consequences

- The two SSM parameters and the Actions secret hold keys from different organizations. A key rotation is per organization: `node tools/app-secrets.mjs set` for B, an Actions secret update for A.
- Every new Claude consumer states which credit it uses and reads the pace before an optional call.
- shared-ai's per-conversation budget (ADR-0019) stays as a safety limit; the pace sits above it.
- When a plan changes (Max to Ultra, cancel), update `CLAUDE_CREDIT_BUDGET_USD` and `CLAUDE_CREDIT_CYCLE_DAY`. Otherwise the pace is wrong but still safe: the credit runs out and calls stop.
