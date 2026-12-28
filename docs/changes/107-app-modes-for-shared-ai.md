# Give shared-ai the access mode of each app (sirloinbh/shared-ai#107)

| File | Change |
|---|---|
| `scripts/lib/generated.mjs` | `backend/src/apps.generated.ts` in shared-ai also exports `APP_MODES`; `REGISTRY_APPS` is unchanged |

shared-ai reads it in a change of its own.
