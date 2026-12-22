# #1713 Design the personal assistant in home

Sub-issue of #1712. On 2026-12-22 the owner asked for a personal assistant that coordinates workouts, study, interviews and personal projects, writes daily, weekly and monthly reports, and notifies the computer and the phone. This change records the design before any code.

## Change

| File | Content |
|---|---|
| `docs/personal-assistant.md` | The design: what the assistant does, its shape, the `schedule_items` tool contract, Google Calendar (own calendar plus free/busy), the planner, the reports, the notifier and its channels, home's tables, secrets, the phased cards and the open points |
| `docs/adr/0035-home-as-personal-assistant.md` | The decision and the options not taken |
| `docs/design.md` | A "Personal assistant" row in the key decisions |

## Owner decisions (2026-12-22)

- Grow `home` instead of a new app.
- Google Calendar sync.
- Channels: Web Push, email and a chat bot (the design picks Telegram; Slack stays possible).
- Reports: a template plus a short Claude summary.

## Choices made without asking

- Calendar access is the app's own calendar plus free/busy only, not the content of other events.
- The daily brief has no Claude summary (cost); weekly and monthly do.
- Email goes through Amazon SES because the servers already run on AWS.

## Checks

- `npm run check:docs`
