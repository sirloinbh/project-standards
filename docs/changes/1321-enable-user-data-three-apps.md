# #1321 Turn on the per-user data pattern for workout-memo, health-log and dev-career-portfolio

- Issue: https://github.com/sirloinbh/project-standards/issues/1321 (epic; app cards workout-memo#573, health-log#422, dev-career-portfolio#353)
- Branch: `chore/1321-enable-user-data-three-apps`
- Coordinator decision 2026-12-19 (round n).

## Changes

- `registry/projects.json`: `features.userData: true` for the three apps, so the next sync PR delivers `backend/src/standard/user-data.ts` (templates/user-data, #1350) to them.
- Generated docs and the sync snapshot follow from that.

## Not done

- No app uses the file yet. Each app card adopts it in its own PR; the stage that backfills `user_id` on existing rows waits for the user's OK.
