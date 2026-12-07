# #1328 Pilot: turn on features.feedback for life-journal

`registry/projects.json` sets `"feedback": true` for life-journal, so the next sync delivers `backend/src/standard/feedback.ts` and `frontend/src/lib/feedback.ts` there (templates/feedback). The sync snapshot lists the two new files. In life-journal, a follow-up PR adds the migration, mounts the routes, documents them in `docs/api.md` and OpenAPI, and mounts the kit `FeedbackButton` (design-system 1.7.0) with `sendFeedback` as `onSend`, following docs/feedback.md.

Verification: `npm run check` passes.
