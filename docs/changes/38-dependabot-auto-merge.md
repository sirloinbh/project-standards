# #38 Merge patch and minor dependency updates automatically after CI (card: sirloinbh/shared-security#38)

## Changes

- `templates/app/.github/workflows/dependabot-auto-merge.yml` and the same file under `templates/service/`: `pull_request_target`, only for `dependabot[bot]`, `dependabot/fetch-metadata` (SHA in `versions.json` `actions.fetchMetadata`, v3.1.0 published 2026-04-20), `gh pr merge --auto --merge` for minor-patch groups (waits for the required checks), label `major-update` for major ones.
- `templates/common/labels.json`: the `major-update` label.
- `scripts/lib/repo-settings.mjs`, `docs/repo-settings.md`: baseline row "Allow auto-merge" (required, the workflow needs it).
- `scripts/lib/ops.mjs`, `scripts/lib/compliance.mjs`: the report column "Dependabot PRs open over 7 days" (✗ items count as failures).
- ADR-0037 and `docs/dependency-policy.md`: mechanism and the `GITHUB_TOKEN` caveat (a merge by the token starts no push CI run, so the commit deploys with the next merge).
- Tests: ops, repo-settings, dependabot; sync snapshot regenerated (the two workflow files are new for apps and services).

## User steps after merge

- Turn on "Allow auto-merge" in each app and service repo (the daily report lists the ✗).
- To see a patch PR merge and a major PR stay open: wait for the first Dependabot PRs after the sync (the done-when of the card).

## Follow-up (coordinator, 2026-12-22): repos without auto-merge

job-hunt, shared-security and shared-billing are private on the Free plan: no auto-merge and no branch protection. The workflow now falls back to waiting for the PR's checks (`gh pr checks --watch --fail-fast`) and merging with `gh pr merge --merge` only when they pass; a failing check leaves the PR open with a notice and the job stays green. The settings row reports `plan` (shown as "— plan") for a private repo with auto-merge off, not ✗.
