# Where a token shared by two services lives in SSM (#1827)

| File | Change |
|---|---|
| `docs/adr/0014-app-secrets-ssm-paths.md` | Amendment: the caller's copy is under the caller's own path; options compared |
| `scripts/lib/env-tags.mjs`, `scripts/standards-check.mjs` | A shared service is warned about an `@ssm=` tag on another path |
| `scripts/lib/sync-plan.mjs`, `scripts/lib/manifest.mjs` | The manifest of a shared service carries its name |
