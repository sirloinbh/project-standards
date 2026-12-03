# #1441 msw contract-api tests do not depend on the health response schema

## Why

`templates/msw/.../contract-api.test.ts` read the app's `GET /api/health` and expected an empty body. Once an app describes its responses (#1336, workout-memo#597), the mock answers with a sample body and two of the tests failed.

## Changes

| File | Change |
|---|---|
| `templates/msw/frontend/src/test/contract-api.ts` | `contractResponse` is exported |
| `templates/msw/frontend/src/test/contract-api.test.ts` | The `emptyBody` test uses synthetic operations; the "handlers are back" test only checks that no earlier override answers |

## Tests

`npm run check`.
