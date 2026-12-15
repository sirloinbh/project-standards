# #1668 Write the AI tool audit rows as the caller

- Issue: https://github.com/sirloinbh/project-standards/issues/1668 (epic #1321)
- Branch: `fix/1668-tool-audit-as-caller`

## Purpose

`audit_log` has a forced row-level security policy on `user_id` in every user-scoped app. `registerToolRoutes` wrote the best-effort audit rows (a read tool's row, `denied`, `error`) with the plain pool and no `app.user_id`. Under a database role that row-level security applies to, those inserts would fail and be only logged, so the audit of AI read calls and denials would disappear.

## Changes

- `templates/app/backend/src/standard/tools.ts`: each soft audit row is written in its own short transaction that first sets `app.user_id` to the caller (`set_config('app.user_id', owner, true)`, this transaction only). A write tool's transaction sets the caller before the tool runs, so the tool's own queries and its audit row are the caller's as well. The token check still comes first: an unverified call writes no row.
- `scripts/test/backend-tools.test.mjs`: the soft audit rows are now seen on the client in a transaction; a new test checks that every audit row follows a `set_config` for the caller.

## Not done

- Apps get the file with the next sync. A read tool's own queries still need the app to run them as the caller (`toolsAsCaller` in the four apps); this change covers the audit rows only.
