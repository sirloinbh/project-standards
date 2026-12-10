# Korean-text check

The daily compliance report ([compliance.md](compliance.md)) has a "Korean text" column (#493). It shows, per repo, how many markdown files and how many code-comment lines still contain Korean (Hangul), so the English switch (#453) can be tracked and the Korean text does not come back.

## What is counted

- Markdown files (`.md`, `.mdx`): each file with at least one Hangul line counts once.
- Code-comment lines: lines in source files (JS/TS, shell, YAML, Python, PowerShell, Terraform, HTML, CSS, SQL and similar) where Hangul comes after a comment marker (`//`, `/*`, a leading `*`, `#`, `<!--`). Hangul inside a string literal on a line with no comment marker is not counted.
- Skipped: `node_modules`, `dist`, `build`, `coverage`, `.git`, lockfiles, binary or unknown file types, and snapshot fixtures (`*.snap`, `__snapshots__/`, `snapshots/`, `fixtures/`).

## Result in the report

- `✓`: no Korean found.
- `△ N md, M comments`: a warning, not `✗`. Switch it to `✗` once every repo is translated.
- `—`: the repo was not scanned (unknown status).
- `(partial scan)`: the API scan reads one blob per file, so it is capped at 100 files per repo (markdown first) so the daily run stays well inside the API rate limit (#464). The count is a lower bound; a local run scans everything.
- The "Korean text" section lists the first 10 files per repo.

## Allow list

Literals that code matches on must stay Korean. `DEFAULT_ALLOW` in `scripts/lib/korean-text.mjs` removes them from a line before it is checked:

- The legacy managed-file header (`LEGACY_HEADER_TEXT` from `scripts/lib/render.mjs`).
- The pre-#455 sync commit prefix `chore: 중앙 표준 동기화 (project-standards@`.

To allow another literal, add it to `DEFAULT_ALLOW` and note why in the PR.

## Screen text fails the check (#1129)

The wording of this rule moved to design-system ([screen-text-check.md](https://github.com/sirloinbh/design-system/blob/main/docs/screen-text-check.md), #1167). The check code stays here because it runs inside each app.

The column above is a report. The app-side `npm run standards:check` (`scripts/standards-check.mjs`) also **fails** (group `screen text`) when a frontend source holds Korean outside a comment, because that text can reach a screen (user requirement of 2026-11-26: no Korean on any screen).

- Scanned: `frontend/src/**/*.{ts,tsx,js,jsx,html}`. Comments (`//`, `/* */`) are removed first.
- Not scanned: `*.test.*`, `*.spec.*`, `*.stories.*`, and files under `test/`, `tests/`, `__tests__/`, `__mocks__/`, `fixtures/`, `e2e/`. Samples of user data stay Korean there.
- Code that must recognize Korean input (a CSV header such as `'날짜'`, a label parser for Korean nutrition labels) stays Korean. Mark it with `korean-ok: <reason>` in a comment on the same line or the line above, or put `korean-ok-file: <reason>` anywhere in the file when the whole file does this.
- Do not use the marker for text a user reads. Translate that text instead.

## Apps that keep Korean screen text (#1578)

An app can opt out of the screen text group with `features.koreanUi: true` in `registry/projects.json`. The sync writes `koreanUi: true` into the app's `.standards/manifest.json` registry block, and `standards-check` then skips the `screen text` group for that app. Every other group still runs. The first such app is `job-hunt` (user request 2026-12-10: its issues, PRs, commits, docs and screens are Korean; its `AGENTS.project.md` says so). The compliance report's "Korean text" column still counts that repo's Korean, as information only.
