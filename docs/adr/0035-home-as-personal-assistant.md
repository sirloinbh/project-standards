# 0035. home becomes the personal assistant: one schedule across apps, Google Calendar, reports and notifications

- Status: Accepted (issue #1713, parent #1712; owner decisions 2026-12-22)
- Date: 2026-12-22
- Builds on: [ADR-0017](0017-ai-service-mcp-and-shell.md) (shared-ai and its tool hub), [ADR-0018](0018-job-runner-pg-boss.md) (jobs), [ADR-0033](0033-multi-user-accounts-security-admin-billing.md) (per-user data), [ADR-0014](0014-app-secrets-ssm-paths.md) (secrets in SSM).
- Design: [docs/personal-assistant.md](../personal-assistant.md).

## Context

On 2026-12-22 the owner asked for a personal assistant: plan workouts, study, interviews and personal projects together, write daily, weekly and monthly reports, and send notifications to the computer and the phone.

Most of the parts exist but are spread out:

- Each app keeps its own plans: study-log schedules and review rounds, job-hunt interviews, plan-routine routines, workout-memo sessions, cert-manager exam dates. Nothing sees them together.
- `home` already reads every app through shared-ai (`today_summary`, #1312), runs pg-boss jobs, and sends Web Push (home#8).
- shared-ai writes one cross-app review a week with Claude (#1316).
- study-log syncs its schedules one way to Google Calendar (study-log#366).

## Decision

1. **The assistant is `home`.** No new app. home gets screens for the schedule, the rules, the reports and the notifications, and its own tables for them, scoped per user.
2. **Apps share their plans through one read tool, `schedule_items`**, with a fixed shape ([personal-assistant.md section 3](../personal-assistant.md#3-the-schedule_items-tool-central-contract)), read through shared-ai like `today_summary`. Apps stay the source of their own plans.
3. **Google Calendar is the calendar.** home writes to its own "Assistant" calendar (`calendar.app.created`) and reads only free and busy times of the other calendars. The Google client, the token cipher and the sync planner become one central template shared with study-log.
4. **The planner suggests; the owner confirms.** A pure planning function places flexible work around fixed events and reports clashes. Nothing is written to Google until it is confirmed.
5. **Reports are a template plus a short Claude summary.** home builds the figures; shared-ai's weekly review grows into a review for a day, week or month. The daily brief uses no Claude. (Changed by [ADR-0036](0036-two-claude-credits-split-and-paced.md): every report, the daily brief included, has a Claude summary.)
6. **One notifier, three channels:** Web Push, email (Amazon SES) and Telegram, with settings per kind, quiet hours and a dedupe key per send.

## Options not taken

| Option | Why not |
|---|---|
| A new `assistant` app (slot 19) | Clean separation, but it would duplicate home's shared-ai reading, jobs and push, and split "today" across two apps. The owner chose to grow home |
| A calendar only inside the app | Simpler, but the plans would not show in the phone's calendar, and interviews accepted in Gmail would be invisible |
| An `.ics` feed | Read-only and refreshed slowly by phone calendars (hours), and it cannot see the owner's busy times |
| Full read access to every calendar (`calendar.events` or `calendar.readonly`) | Shows the content of every event to home. Free/busy is enough to plan; it can be widened later if the owner asks |
| Claude in every report | About 30 more calls a month for the daily brief, which is mostly figures |
| Slack as the chat channel | Fits a team; for one person Telegram is free and simpler. The channel interface keeps Slack possible |

## Consequences

- Every app that holds plans registers `schedule_items` (a tracking issue with one checkbox per app).
- home turns on `features.userData`; its new tables follow the per-user pattern.
- New user steps: the Google OAuth client for home, SES domain verification and production access, the Telegram bot, and their secrets in SSM. Opening home to other users needs Google's verification of the consent screen, because calendar scopes are sensitive.
- shared-ai's weekly review changes from "week only" to a period; its stored rows and the home review card keep working for the week.
