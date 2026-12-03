# #1312 The `today_summary` tool contract

- Issue: [#1312](https://github.com/sirloinbh/project-standards/issues/1312)
- Branch: `docs/1312-today-summary-contract`
- Date: 2026-12-03 (Asia/Seoul)

## Change

`docs/ai-tools.md` gets a section for the read-only `today_summary` tool every app registers (decision B of 2026-12-03: the home screen is the new app repo `home`, which reads each app through shared-ai and this tool). It fixes the result shape (`date`, `headline`, `items`, `empty`, `path`) and the rules (read-only, no free text, owner scope), so the per-app tool PRs and the home screen agree.

## Verification

- `npm run check:docs`
