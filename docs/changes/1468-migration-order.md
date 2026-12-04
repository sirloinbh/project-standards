# #1468 Fail CI when a new migration sorts before the newest one on main

## Why

The deploy runner refuses a migration file that sorts before an applied one. A PR like that is green in CI and merges, then the autodeploy fails and production stays on the old build. dev-career-portfolio hit this on 2026-12-04 (`020_education_attachments.sql` after `022_application_forms.sql`), which also left the #1455 guard off there.

## Changes

| File | Change |
|---|---|
| `scripts/migration-order.mjs` | Compares the migration files a pull request adds (`git diff --diff-filter=AR HEAD^1 HEAD`) with the newest name on main (`git ls-tree HEAD^1`) by plain string order, the runner's own rule. Prints one `::error` per file and exits 1; skips (exit 0) when there is no parent commit |
| `templates/index.json` | Vendors it as `.standards/migration-order.mjs` for the `app` profile |
| `.github/workflows/reusable-app-ci.yml` | New step "Migration order" in `verify`, pull requests only, before the warnings-only migration check |
| `docs/conventions/database.md` | Section 8a: the rule and how to fix a failure |
| `scripts/test/migration-order.test.mjs`, sync snapshot | Tests on a real temporary git repo shaped like the merge commit |

## Not covered

- Two migrations added by two open PRs with the same number: each is fine against main, the second to merge fails on its own re-run (CI runs again after a rebase or when main moves).
- Files renamed from a number already on main change a checksum, which the runner reports separately.
