# migration-lint reads past comments with apostrophes (#1570)

- `scripts/migration-lint.mjs`: comments, string literals, quoted names and dollar-quoted bodies are removed in one left-to-right pass. Before, strings were removed first, so `-- it's a note` started a fake string that swallowed the next statement.
- `scripts/test/migration-lint.test.mjs`: apostrophe in line and block comments, `--` inside a string and inside a quoted name.
- The linter is vendored into the apps (`.standards/migration-lint.mjs`), so the sync PRs carry the change.
