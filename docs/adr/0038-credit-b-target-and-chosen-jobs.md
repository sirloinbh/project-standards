# 0038. Credit B pays for chosen jobs up to $100 a month and does not have to be used up

- Status: Accepted (issue #1949, parent #1715; owner decision 2026-12-30)
- Date: 2026-12-30
- Amends: [ADR-0036](0036-two-claude-credits-split-and-paced.md), decisions 3 and 4, for credit B only. Credit A keeps them as they are.

## Context

- ADR-0036 asked to use up both monthly credits. For credit B (app features) this gave work to a larger model or a longer text only because credit was left, not because the result got better.
- A count for sirloinbh/shared-ai#89 on 2026-12-30 showed that the running app jobs need about $11 a month. The owner then chose seven new jobs from a list of twelve, together about $74 a month by estimate, and a target of $100 a month.

## Decision

1. **The target for credit B is $100 per cycle** (`CLAUDE_CREDIT_BUDGET_USD=100` for shared-ai). It is below the credit of $200. What is left at the end of a cycle may expire. shared-ai uses the same number as its hard stop, so all its Claude calls together stay below it.
2. **A new job needs a use first, then a budget.** It is built when the owner chose it, not to spend credit.
3. **Each new job has a fixed model and effort.** The pace of ADR-0036 does not move it to a more expensive model. It still stops the job when 90% of the target is spent, so the 10% reserve for interactive use stays.
4. **Each new job has its own monthly cap and a switch.** At the cap the job stops until the next cycle and the other jobs go on. The switch turns one job off without a code change.
5. **The jobs that ran before 2026-12-30 keep the pace of ADR-0036**, measured against the new target. A daily job makes no Claude call on a day without new records.
6. **After the first week of a job its real cost is compared with the estimate**, and the result is written on the card of the job.
7. **The new jobs send no health, diary or money records to Claude.** The company and job match sends the resume; the owner was told and agreed.

The chosen jobs, with the estimate per month and the card:

| Job | Model | Estimate | Card |
|---|---|---|---|
| Tech news brief with article summaries | Sonnet 5.6 for the summaries, Opus 5.6 for the brief | $12.60 | sirloinbh/news-digest#199 |
| Security advisories that affect the owner's projects | Opus 5.6 | $7.80 | sirloinbh/news-digest#200 |
| Coding problem of the day | Opus 5.6 | $3.34 | sirloinbh/shared-ai#168 |
| Interview questions from the owner's merged code | Opus 5.6 | $8.80 | sirloinbh/shared-ai#166 |
| Weekly portfolio case study | Fable 5.2 | $11.18 | sirloinbh/shared-ai#167 |
| Company and job match | Fable 5.2 | $20.67 | sirloinbh/dev-career-portfolio#594 |
| Weekly technology trend report | Fable 5.2 | $9.46 | sirloinbh/news-digest#198 |

## Options not taken

| Option | Why not |
|---|---|
| Keep the target at $200 and let the pace raise the models | Costs more without a better result; the owner chose $100 |
| One cap for all new jobs | One job that runs away would stop the others |
| Let the pace choose the model of the new jobs too | The estimates the owner chose from would no longer hold |

## Consequences

- #1715 no longer asks for less than 15% unused on credit B. Credit A keeps that goal.
- The estimates count tokens and web searches with the price table in shared-ai (`backend/src/pace.ts`). The Console stays the bill (ADR-0019).
- Raising the target or adding a job is an owner decision and changes this ADR or a later one.
