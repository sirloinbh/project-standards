# New apps report the deployed commit in /api/health (#1693)

## What changed

- `scaffold/app/backend/src/routes/health.ts` answers with `healthBody()` from the managed `standard/health.ts`, so the body is `{ status: 'ok', commit }`.
- `scaffold/app/backend/src/openapi.ts`: the health schema gains `commit` (string or null); the health test expects `commit: null` without `APP_COMMIT`.
- `scaffold/app/compose.yaml`: the `api` service gets `APP_COMMIT: ${IMAGE_TAG:-}`.

## Why

The admin operations screen (#1621) shows each app's deployed commit. `health.ts` is delivered by sync, but `compose.yaml` and the health route are app-owned, so the sync cannot wire them. New apps now start wired; the existing apps get a per-app PR each.

## Checks

- `npm run check`.
