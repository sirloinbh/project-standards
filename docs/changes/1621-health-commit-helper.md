# Health answer with the deployed commit (#1621)

## What changed

- New managed file `templates/app/backend/src/standard/health.ts`: `appCommit(env)` reads `APP_COMMIT` and returns it only when it is a 7 to 40 character lower-case git hash (else `null`), and `healthBody(env)` returns `{ status: 'ok', commit }`. It imports nothing.
- `scripts/test/backend-health.test.mjs` tests both functions.
- `docs/directory-rules.md` says how an app uses it: `APP_COMMIT: ${IMAGE_TAG:-}` on the `api` service in `compose.yaml`, and `res.json(healthBody())` in `GET /api/health`.
- The sync snapshot lists the new file for the app group.

## Why

The admin console's operations screen (shared-security, #1621) shows the deployed commit from `/api/health`. No app returned it, and the deploy script's `IMAGE_TAG` reaches compose but not the container.

## Not done here

Nothing is wired in an app yet. Each deployed app gets its own issue for the compose line and the health route, under #1621. The sync delivers only the helper.

## Tests

`npm run check`.
