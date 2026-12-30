# Personal assistant in home (#1712)

The `home` app grows from a today-at-a-glance screen into a personal assistant. It sees the plans in every app, keeps them in Google Calendar, suggests a schedule that does not clash, writes daily, weekly and monthly reports, and sends notifications to the computer and the phone. The decision and the options not taken are in [ADR-0035](adr/0035-home-as-personal-assistant.md).

Owner decisions on 2026-12-22:

| Question | Decision |
|---|---|
| Where it lives | Grow `home`; no new app |
| Calendar | Google Calendar sync |
| Channels | Web Push (PWA), an email digest and a chat bot |
| Reports | A fixed template with the figures, plus a short Claude summary |

## 1. What the assistant does

| Job | Example |
|---|---|
| See every plan in one place | The next 14 days: study-log sessions and review rounds, job-hunt interviews, workout-memo sessions, plan-routine routines, cert-manager exam dates, Google Calendar busy times, and blocks for personal projects |
| Plan around clashes | "3 workouts a week, 90 minutes of study a day, no plans after 23:00": the planner places the blocks into free time, keeps fixed events where they are, and shows every clash |
| Prepare for big events | A new interview in job-hunt adds preparation blocks in the days before it, a reminder the evening before and one an hour before, and makes that day's workout light |
| Report | A morning brief every day, a weekly review on Sunday evening, and a monthly review on the 1st. Each report compares planned and done, gives the figures, and suggests changes |
| Notify | Reminders, clashes, reports and approvals arrive by Web Push, email or Telegram, depending on the kind and the time |

It does not:

- change other apps' data on its own. In phase 3 it may call another app's write tool only after the owner confirms (`destructive` tools always ask, [ai-tools.md](ai-tools.md)).
- read the content of Google Calendar events outside its own calendar. It sees only when the owner is busy (section 4).
- send free text the owner wrote (memos, journal entries, answers) to Google, email or Telegram.

## 2. Shape

```
                    ┌──────────────── home (assistant) ────────────────┐
 phone / PC  ◀──────┤ screens: Today · Schedule · Rules · Reports ·    │
 (PWA, push)        │          Notifications                           │
                    │                                                  │
 Telegram  ◀────────┤ Notifier ── channels: web-push, email, telegram  │
 Email (SES) ◀──────┤    ▲                                             │
                    │    │ pg-boss jobs (Asia/Seoul cron)               │
                    │ Planner (pure)   Reports   Calendar sync         │
                    └────┬──────────────┬─────────────┬────────────────┘
                         │ service call │             │ Google Calendar API
                         ▼              ▼             ▼
                 shared-ai tool hub   shared-ai     "Assistant" calendar (write)
                 schedule_items,      period review  free/busy of the other
                 today_summary        (Claude)       calendars (read)
                         │
        study-log · job-hunt · workout-memo · plan-routine · cert-manager · ...
```

- **home owns** the rules, the planned blocks, the reports, the notification settings and the log, the Google connection, and the chat-bot link. Every table follows the per-user pattern ([user-data.md](user-data.md)); `features.userData` is turned on for home.
- **The apps own** their plans. home reads them through shared-ai with one new read tool, `schedule_items` (section 3), the same way the Today cards read `today_summary`.
- **shared-ai owns** the Claude calls and their budget. The weekly review (#1316) grows into a review for any period (section 6).

## 3. The `schedule_items` tool (central contract)

Every app that holds plans registers one read-only tool with the same shape, as with `today_summary`. The full contract, with the input schema and the rules, is in [ai-tools.md](ai-tools.md#the-schedule_items-tool-1721); the summary:

Input: `{ from: YYYY-MM-DD, to: YYYY-MM-DD }`, at most 62 days, Asia/Seoul dates.

Result: `{ items: ScheduleItem[] }`, at most 200 items.

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Stable within the app, for example `review-412`. home stores `app` + `id` |
| `kind` | `workout`, `study`, `interview`, `exam`, `routine`, `task`, `other` | Used for the rules, the colors and the notification kinds |
| `title` | string, at most 60 characters | Built from structured fields (`Chapter 3 review`, `Acme interview, round 2`), never from a memo |
| `start` | `YYYY-MM-DD` or an ISO date-time with `+09:00` | A date alone means an all-day or "some time that day" item |
| `minutes` | integer or null | Planned length; null when the app does not know |
| `fixed` | boolean | `true` when the time cannot move (an interview, an exam). `false` lets the planner suggest a time |
| `status` | `planned`, `done`, `skipped` | For the planned-and-done figures in the reports |
| `path` | string starting with `/` | Where the item opens in its app |

Rules: read-only, a few indexed queries, the usual `<app>:read` scope, scoped to the signed-in user. First apps: study-log (schedule items, review rounds), job-hunt (interviews, deadlines), plan-routine (routines), workout-memo (planned sessions), cert-manager (exam and application dates). An app without plans does not register it.

## 4. Google Calendar

home creates its own calendar, **Assistant**, and writes only there. It reads only free and busy times from the owner's other calendars.

| Item | Decision |
|---|---|
| Scopes | `calendar.app.created` (create the Assistant calendar and change its events) and `calendar.freebusy` (busy times only, no titles). Check both scope names against Google's list when phase 2 starts |
| What is written | Confirmed blocks and the plans of the apps (title, time, kind, and a link to the app). Never memos |
| What is read | Busy intervals of the owner's other calendars for the planning window. An interview the owner accepted in Gmail is busy time even before it is in job-hunt |
| Direction | One-way for content: the app or home is the source; a change made in Google to an Assistant event is overwritten on the next sync |
| Sync | A reconciler, as in study-log (#366): compare what should exist with the events made before, then create, move or delete the difference. Runs after a change (short delay), every 15 minutes as a job, and on "Sync now" |
| Tokens | The refresh token is encrypted with AES-256-GCM (`CALENDAR_TOKEN_KEY`) and never logged; the OAuth `state` is HMAC-signed and expires in 10 minutes |
| Shared code | study-log already has a Google client, a token cipher and a sync planner. Phase 2 moves them to one central template (`features.googleCalendar`) used by both apps instead of copying them |

Opening home to other users (ADR-0033) needs Google's verification of the OAuth consent screen, because calendar scopes are sensitive. Until then the Google client stays in testing mode with the owner as the test user.

## 5. The planner

The planner is a pure function, so it can be tested without a database or Google:

```ts
planWindow({ from, to, busy, items, blocks, rules, now }): { proposals, conflicts }
```

| Input | Source |
|---|---|
| `busy` | Google free/busy and the `fixed` app items |
| `items` | `schedule_items` of every app (flexible ones may be placed) |
| `blocks` | home's own blocks: confirmed ones stay, proposed ones may move |
| `rules` | The owner's rules (below) |

**Rules** (table `assistant_rules`) are short and structured, not free text:

| Rule kind | Example |
|---|---|
| Weekly target | `workout`: 3 sessions of 60 minutes, preferred 07:00 to 08:30, not on two days in a row |
| Daily target | `study`: 90 minutes, preferred after 20:00, can split into 2 blocks of at least 45 minutes |
| Project time | "project-standards": 4 hours a week, blocks of at least 60 minutes |
| Event preparation | `interview`: 2 blocks of 60 minutes in the 3 days before; that day a workout is light or moved |
| Limits | Sleep 00:00 to 07:00, quiet hours 23:00 to 07:00, a 15-minute gap between blocks, at most 3 hours of planned blocks on a working day |

How it plans:

1. Fixed events and confirmed blocks are placed first and never moved.
2. A **conflict** is an overlap of two fixed things, or a target that cannot fit in the window. Conflicts are shown and notified; the planner does not solve them silently.
3. Flexible items and targets are placed greedily: earliest deadline first, then by rule priority, at the preferred time if free, else the closest free slot that keeps the limits.
4. The result is a set of **proposals**. Nothing goes to Google until the owner confirms them, one by one or "accept all", on the Schedule screen or from the notification. Per rule, the owner may later allow auto-confirm.
5. It runs every night at 21:00 for the next 7 days, and again after a change in an app (seen by the 15-minute sync) or a rule.

**Talking to it.** home serves its own AI tools (`list_plan`, `propose_plan`, `confirm_blocks`, `move_block`), so the AI shell can do "move tomorrow's workout to the evening" or "I have an interview on Friday at 14:00". The write tools ask for confirmation.

## 6. Reports

| Report | When (Asia/Seoul) | Content | Claude |
|---|---|---|---|
| Morning brief | Every day at 07:00 | Today's plan in order, clashes, what is due, yesterday's planned and done, one line per app from `today_summary` | Yes: a short summary of the day and one suggestion ([ADR-0036](adr/0036-two-claude-credits-split-and-paced.md)) |
| Weekly review | Sunday at 20:00 | Planned and done per kind, figures per app, the best and the worst day, next week's plan and clashes | Yes: at most 200 words of review and 2 or 3 suggestions |
| Monthly review | The 1st at 09:00 | The weekly figures over the month, the goal levels (ADR-0032) where they exist, trends | Yes: at most 300 words |

- **The template part** is built by home from its own tables (blocks planned, confirmed, done) and the apps' tools. It is correct even when Claude fails.
- **The Claude part** comes from shared-ai with the same tool loop, read-only tools, budget check and `ai_usage` row. The day and month reviews are in `period_reviews` behind `POST /api/service/review` with `{ period }` (shared-ai#91); the week stays in `weekly_reviews` and its routes. Per-app insights come from `POST /api/service/insights` with `{ since }` (shared-ai#92). home asks with its service token and stores the text with the report; the Reports screen can filter the insights per app (home#36).
- Reports are stored in home (`reports`: user, period, start, end, the template data as JSON, the summary text, created) and shown on the Reports screen with history. A job that runs twice finds the stored row and does nothing ([ADR-0018](adr/0018-job-runner-pg-boss.md)).

## 7. Notifications

One **notifier** in home sends everything. A notification has a kind, a reference, a title (at most 100 characters), a body (at most 300) and a link into home or the app.

| Kind | Example | Default channels |
|---|---|---|
| `reminder` | "Workout in 30 minutes", "Interview tomorrow at 14:00" | Web Push, Telegram |
| `urgent` | "Interview in 1 hour" | Web Push, Telegram, also during quiet hours |
| `conflict` | "Friday: study block clashes with a new interview" | Web Push, Telegram |
| `proposal` | "4 blocks are proposed for next week" | Web Push |
| `report` | Morning brief, weekly and monthly review | Email (the full report), Web Push (a short line with a link) |

| Channel | How | Notes |
|---|---|---|
| Web Push | The shared Web Push files home already uses ([web-push.md](web-push.md)) | Desktop browsers and Android; on iOS only after "Add to Home Screen" |
| Email | Amazon SES in `ap-northeast-2`, from `assistant@daysofme.com` | HTML and plain text versions; reports and digests only, not every reminder |
| Telegram | A bot (`sendMessage` over HTTPS, plain `fetch`) | The owner links a chat once with a one-time code (`/start <code>`). Reliable on phones without installing the PWA |
| KakaoTalk | Reviews and insights (home#43, owner request 2026-12-22) | Needs a Kakao developer app and the owner's consent; the user steps are in home#43 |

Rules:

- Settings per kind: which channels, and the lead time of reminders (for example 30 minutes, the evening before at 21:00).
- Quiet hours: nothing but `urgent` between 23:00 and 07:00; the rest waits until 07:00.
- Each send has a dedupe key (`kind:ref:slot`) in `notification_log`, so a job that runs twice sends once. A failed channel is retried by pg-boss with a back-off; the other channels are not held up.
- The log keeps the kind, the channel, the time and the result, never the device endpoint, the chat id in clear, or the text.
- Telegram and email go to third parties: they carry titles and times only, the same text the screen shows.

## 8. Data in home

| Table | Holds |
|---|---|
| `assistant_rules` | The rules of section 5 |
| `planned_blocks` | Proposed and confirmed blocks: kind, title, start, minutes, source rule or app item, status, Google event id |
| `app_items_cache` | The last `schedule_items` answer per app and window, for the screens and the planner when an app is down |
| `calendar_connection`, `calendar_events` | The Google connection (encrypted token) and the events home made |
| `reports` | Section 6 |
| `notification_settings`, `notification_channels`, `notification_log` | Section 7; the Telegram chat id is encrypted like the Google token |

All tables carry `user_id` with row-level security. The existing `push_subscriptions` and `review_pushes` stay.

## 9. Secrets and settings

| Variable | Use | Stored |
|---|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Calendar sign-in (`https://home.daysofme.com/api/calendar-sync/callback`, the same path as study-log so the shared template keeps one route) | SSM, the secret as `@secret` |
| `CALENDAR_TOKEN_KEY` | Encrypts the refresh token and the chat id | SSM `@secret` |
| `SES_FROM`, AWS role of the server | Email | The server's instance role gets `ses:SendEmail` for that identity only |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | The bot | SSM `@secret` |
| `AI_SERVICE_TOKEN` | Service calls to shared-ai (already set for the weekly review push) | SSM `@secret` |

Without a group's variables that channel or feature is off and its screen says so, as Web Push does today.

## 10. Phases

Each line is one card. Cards in home are registered in `sirloinbh/home`; cards that repeat across apps get one tracking issue here with a checkbox per repo (std-backlog section 1). `[user]` marks a user step (`needs-user`).

| Phase | Card | Repo |
|---|---|---|
| 1 Plans in one place | The `schedule_items` contract in ai-tools.md | project-standards |
| | `schedule_items` in study-log, job-hunt, plan-routine, workout-memo, cert-manager | tracking issue, one PR per app |
| | home: turn on `features.userData`, add the assistant tables | home |
| | home: Schedule screen, the next 14 days from every app, with the cache | home |
| 2 Google Calendar | Move study-log's Google client, token cipher and sync planner into a central template | project-standards, study-log |
| | `[user]` Google OAuth client for home (redirect URI, scopes, test user), `CALENDAR_TOKEN_KEY` in SSM | — |
| | home: connect, free/busy read, write the app plans to the Assistant calendar | home |
| 3 Planner | home: Rules screen and table | home |
| | home: `planWindow`, conflicts, proposals and confirm, nightly job | home |
| | home: AI tools for the plan | home |
| 4 Reports | shared-ai: period review for a day, week or month, and per-app insights (done: shared-ai#91, shared-ai#92) | shared-ai |
| | home: reports table, the three jobs, Reports screen | home |
| 5 Notifications | home: notifier, settings per kind, quiet hours, log; Web Push as the first channel | home |
| | `[user]` SES: verify `daysofme.com` (DKIM), leave the sandbox, allow the server role | shared-aws-infrastructure |
| | home: email channel and report emails | home |
| | `[user]` Telegram: create the bot, put the token in SSM | — |
| | home: Telegram channel, chat linking, webhook | home |
| | `[user]` and home: KakaoTalk channel for reviews and insights (home#43) | home |

Phases 1, 4 and 5 (Web Push only) do not wait for any user step, so they can start first; phase 2 waits for the Google client.

## 11. Open points

- **Telegram or Slack.** The design uses Telegram: one person, a free bot, a reliable phone app. Slack would fit if the owner already lives in Slack; the notifier has a channel interface, so a Slack channel is one more card.
- **Reading event titles.** Free/busy keeps the other calendars private. If the owner wants the brief to name their other events, the scope becomes `calendar.events.readonly`, which shows every event's content to home.
- **Writing into apps.** Phase 3 only proposes and writes home's own blocks. Letting a confirmed block create a study-log schedule item or a workout-memo plan needs a write tool in each app; decide after phase 3 is used for a while.
- **Claude cost.** The owner asked on 2026-12-22 to use the monthly credit instead of saving it (#1715). Every report has a Claude summary, and the depth of each one follows the pace of [ADR-0036](adr/0036-two-claude-credits-split-and-paced.md), since 2026-12-30 against a target of $100 a month ([ADR-0038](adr/0038-credit-b-target-and-chosen-jobs.md)).
