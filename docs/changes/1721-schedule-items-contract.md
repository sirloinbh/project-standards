# #1721 The `schedule_items` tool contract

Sub-issue of #1712, phase 1 of the personal assistant ([personal-assistant.md](../personal-assistant.md)).

## Change

| File | Content |
|---|---|
| `docs/ai-tools.md` | New section for the read-only `schedule_items` tool: input (`from`, `to`, at most 62 days), the item fields, the rules, and the first apps |
| `docs/personal-assistant.md` | Section 3 links to the full contract |

## Decisions

- **Titles.** A name the person gave the plan itself (a company, a chapter, a routine) is allowed in `title`; notes are not. Without it the schedule and the calendar would show only "Interview". It goes only to the owner's own calendar and notifications.
- **Done and skipped items are returned** so the reports can compare planned and done.
- **200 items at most**, cut in `start` order; home asks again with a shorter range.

## Checks

- `npm run check:docs`
