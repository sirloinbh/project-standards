# Read APP_COMMIT with bracket access in the health helper (#1693)

`backend/src/standard/health.ts` read `env.APP_COMMIT`. Apps that enable `noPropertyAccessFromIndexSignature` (workout-memo) fail `tsc` with TS4111, so their Docker build broke on the sync PR. The helper now reads `env['APP_COMMIT']`.

## Checks

- `node --test scripts/test/backend-health.test.mjs` and `npm run check`.
