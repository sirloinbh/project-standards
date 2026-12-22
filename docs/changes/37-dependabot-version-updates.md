# #37 Dependabot version updates with a 14-day cooldown (card: sirloinbh/shared-security#37)

## Changes

- [ADR-0037](../adr/0037-dependabot-version-updates-with-cooldown.md): npm and github-actions, weekly, grouped, 14-day cooldown (own packages excluded), central packages ignored, auto-merge of patch and minor in the app repos too (user decision 2026-12-22, recorded for #38).
- `templates/app/.github/dependabot.yml`, `templates/service/.github/dependabot.yml`: version updates on (limit 5), cooldown, groups for version and security updates, `ignore:` for central packages and actions.
- `scripts/lib/vars.mjs`: `dependabot.ignoreNpm` and `dependabot.ignoreActions` template variables built from `versions.json`.
- `docs/dependency-policy.md`, `docs/repo-settings.md`, `docs/design.md`, ADR-0029 table: wording.
- `scripts/test/dependabot.test.mjs`: new expectations; sync snapshot regenerated.

## Not in this PR

The auto-merge workflow and its label (#38) follow in the next PR; until it lands, grouped PRs are merged by hand like today's security PRs.
