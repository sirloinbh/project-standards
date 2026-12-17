# #1328 Feedback list for the owner only, and daily active users

## Change
- `templates/feedback/backend/src/standard/feedback.ts`: `GET /api/feedback` answers 403 to a signed-in non-owner; `ACTIVE_USERS_SQL`, `markActiveUser` and the `activeUsers` option store a per-day hashed user marker (secret kept for one day only); the prune also covers `usage_users`.
- `templates/deploy/deploy/report.sh.tmpl`: the daily report adds `active users (2 days): <day> <n>, ...`.
- `docs/feedback.md`: adoption steps and the privacy design.
- Tests: `scripts/test/feedback.test.mjs`, `scripts/test/deploy-report.test.mjs`.

## Not changed
- GitHub issue from a message needs a server token: a user step, not part of this change.
- Apps keep their current behaviour until they set `activeUsers: true` and run `ACTIVE_USERS_SQL`; no migration is forced by the sync.
