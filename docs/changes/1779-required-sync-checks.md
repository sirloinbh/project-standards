# 1779. A sync PR is green only when its required CI jobs succeeded

- `sync.config.json` names the CI jobs that must succeed on a sync PR (`requiredChecks`, per profile or per target). `npm run registry:check` fails for a target that has neither them nor a `noCi` mark. No target has that mark today.
- The wave gate and the automatic merge wait until each of those jobs succeeded. Before, one skipped job, or no check at all for 3 minutes, counted as green, so a change could pass when CI never ran.
- A check is matched by its job name: `ci / verify` and `test (node 24)` are `verify` and `test`.
- A `pull_request` workflow that could not start is red at once where the sync App can read Actions. Without that permission the wait ends in a timeout, which holds the later waves and the merge as well.
- This replaces the rule for PRs without checks in [1055-sync-waves.md](1055-sync-waves.md).
- Files: `scripts/lib/sync-waves.mjs`, `sync-merge.mjs`, `registry.mjs`, `scripts/sync.mjs`, `sync.config.json` and its schema, `docs/design.md`, `docs/adr/0030-sync-prs-merge-themselves.md`.
