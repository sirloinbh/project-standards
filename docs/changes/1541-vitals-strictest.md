# #1541 Web Vitals path normalizer under the strictest preset

## Why

`normalizePath` in `templates/vitals/backend/src/standard/vitals.ts` indexed `raw.split(/[?#]/)[0]`, which is `string | undefined` under `noUncheckedIndexedAccess`. An app on the strictest tsconfig preset (workout-memo#581, #1335) failed to compile the managed file and cannot edit it.

## Changes

- `templates/vitals/backend/src/standard/vitals.ts`: `(raw.split(/[?#]/)[0] ?? '')`. `split` always returns at least one element, so the fallback never changes a result.

## Verification

`npm run check` (see the PR).
