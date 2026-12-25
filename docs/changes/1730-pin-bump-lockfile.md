# #1730 Document the lockfile step after a central pin bump

## Research

- `sync.mjs` edits only the managed `package.json` fields. Refreshing the lockfile inside the sync would need `npm install` in every app clone on the runner, a heavy step that also resolves the registry at sync time. The by-hand commit is small and already approved practice (#114, #367).

## Change

| File | Content |
|---|---|
| `docs/dependency-policy.md` | New section "Pin-bump checklist": expect a stale lockfile in every sync PR, how to refresh it, and the commit message rule |

Decision: document the follow-up instead of automating it (the second option in the issue).

## Verification

- `npm run check` passed.
