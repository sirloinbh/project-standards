# #1654 Raise the Orca running worktree limit to 32

## Change

| File | Content |
|---|---|
| `orca.yaml` | New project-root file with `dev.instance.max_running: 32` (Orca's default is 6), so the owner can run up to 32 worktree instances of this repo at once |

This repo's own `orca.yaml` is not a synced file; `templates/app/orca.yaml` (sent to app repos) is unchanged.

## Checks

- `npm run check`: passed (exit 0).
