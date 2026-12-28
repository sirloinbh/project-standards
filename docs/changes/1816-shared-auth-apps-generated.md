# shared-auth's app list is generated from the registry (#1816)

| File | Change |
|---|---|
| `registry/projects.json`, `registry/projects.schema.json` | `auth.sensitive` marks the two apps with health or body data (moved from shared-auth's hand copy) |
| `scripts/lib/generated.mjs`, `sync.config.json` | shared-auth gets `backend/src/apps.generated.ts` (apps and sites by subdomain) with its sync PR |
| `scripts/lib/auth-apps.mjs`, `scripts/lib/compliance.mjs` | The report prints `unknown` when `apps.ts` cannot be parsed, and nothing to compare once it imports the generated file |
| `README.md` | "Adding a new project" has the step |

shared-auth still has to read the generated file (a card there). Its sync PR merges itself after green CI; the new file is not imported yet, so it changes no behaviour.
