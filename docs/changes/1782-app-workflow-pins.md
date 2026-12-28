# Workflow pins and permissions checked in every repo (#1782)

`scripts/check-workflows.mjs` covers only the workflows written in project-standards, so a repo's own workflow could use a tagged action.

| File | Change |
|---|---|
| `scripts/standards-check.mjs` (synced as `.standards/check.mjs`) | Warns about a `uses:` that is not pinned to a full commit SHA (or image digest) and about a workflow without top-level permissions. Warning only |
| `docs/security/threat-model.md` | Row D5 says what is enforced |
| `scripts/test/standards-check.test.mjs` | Both warnings and the accepted forms |

Left for later (#1782): turn the warning into an error once the apps are clean.
