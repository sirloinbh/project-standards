# 0037. Dependabot version updates with a 14-day cooldown, and patch and minor updates that merge themselves

- Status: Accepted (issues #37 and #38 of sirloinbh/shared-security, parent #22; user decision 2026-12-22)
- Date: 2026-12-22
- Changed: 2026-12-29 (#1777): the workflow runs on `pull_request` and starts CI on `main` after its merge. 2026-12-30 (#1778): without auto-merge it no longer waits for its own check.
- Amends: the "Automatic updates" section of [dependency-policy.md](../dependency-policy.md) (security updates only).
- Builds on: [ADR-0004](0004-own-packages-provenance-instead-of-14-days.md) (own packages), [ADR-0016](0016-agent-reviews-and-merges-own-prs.md) (the agent merges after CI), [ADR-0030](0030-sync-prs-merge-themselves.md) (sync PRs that merge themselves).

## Context

Dependabot opened security updates only (`open-pull-requests-limit: 0`). Version bumps happened only through central sync PRs, so versions fell behind and old versions collected known vulnerabilities. The supply-chain rule "a version must be at least 14 days old" was applied by hand. Dependabot's `cooldown` option can apply it automatically.

## Decision

1. **Ecosystems:** `npm` and `github-actions` in every app and service repo. No `docker` entry: the Dockerfiles are managed files whose image versions (with digests) come from `versions.json`, so a Dependabot change there would fail `standards-check` and be overwritten by the next sync. Docker images are raised centrally.
2. **Update types:** patch, minor and major, weekly, at most 5 open PRs per ecosystem. Version updates are grouped into `version-minor-patch` and `version-major` (`actions-minor-patch` and `actions-major` for Actions). Security updates keep their own two groups.
3. **Cooldown:** `cooldown.default-days: 14` for every update type. Our own `@sirloinbh/*` packages are excluded from the cooldown (they are verified by provenance, ADR-0004). The cooldown applies to version updates only; a security update is never delayed.
4. **Who owns a version:**
   - A package listed in `versions.json` (shared dependencies, optional dependencies, `@sirloinbh/*` packages) and the pinned GitHub Actions and our own reusable workflows belong to the central repo. The template renders them into `ignore:` (`dependabot.ignoreNpm`, `dependabot.ignoreActions` in `scripts/lib/vars.mjs`), so Dependabot and the sync PR never fight. They move only through the sync PR.
   - Any other package belongs to the repo that uses it, and Dependabot updates it. A shared service's backend packages are all its own.
5. **Merging (#38):** a patch or minor group PR merges itself once the required checks pass; a major group PR gets the label `major-update` and stays open for review. **This applies to app repos too, although a merge to an app's `main` is a production deploy** (user decision 2026-12-22): the 14-day cooldown, the required CI checks (including `ioc-scan` and the license check) and the grouping of majors are the safeguards, and the owner can turn it off per repo by deleting the workflow through an `allowedDifferences` entry.
   - Mechanism: `.github/workflows/dependabot-auto-merge.yml` (apps and services). It runs on `pull_request` with a `permissions` key, which raises the read-only token a Dependabot PR gets (GitHub documents this), only for `dependabot[bot]`. Until 2026-12-29 it used `pull_request_target`, which GitHub does not start in a public repo by default, so it never ran there and people merged those PRs. It never checks out the PR, reads `dependabot/fetch-metadata` (pinned by SHA in `versions.json` `actions.fetchMetadata`), and runs `gh pr merge --auto --merge` for the minor-patch groups. `--auto` waits for the required checks of the branch protection, so a red CI leaves the PR open. A major group PR gets the label `major-update`.
   - Where auto-merge is not available (private repos on the Free plan: job-hunt, shared-security, shared-billing) the workflow notices it, polls the PR's checks without its own (#1778), needs CI's `verify` and `docker-build` to be there, and merges the checked commit (`--match-head-commit`) only when all pass; a failing check leaves the PR open. The settings row shows "— plan" there, not ✗.
   - Otherwise it needs the repo setting "Allow auto-merge" (a baseline row in `docs/repo-settings.md`, checked daily). Turning it on is a user step per repo.
   - The compliance report has a column "Dependabot PRs open over 7 days" (✗ when the auto-merge did not clear a PR).
6. **Sync PRs are separate:** the sync keeps raising central versions as before; Dependabot PRs never touch managed fields.

## Consequences

- Versions of repo-owned packages stay current without manual work, and only releases that survived 14 days arrive.
- A malicious release that is detected and withdrawn within 14 days never reaches a repo. One that stays undetected longer would still arrive: `ioc-scan` and `npm audit` stay in CI.
- A merge made with the workflow's `GITHUB_TOKEN` starts no `push` run (GitHub's rule against loops). So the workflow waits for the merge and then starts `ci.yml` on `main` itself (`workflow_dispatch`, `actions: write`), and autodeploy deploys the commit once that run is green (#1777).
- When the merge comes later than the 40 minutes the workflow waits, no run is started. autodeploy then sends a fail signal once a commit has had no finished CI for 60 minutes (`AUTODEPLOY_PENDING_LIMIT`).
- More PRs: up to 4 per repo per week, which the auto-merge workflow clears. The compliance report counts Dependabot PRs open longer than 7 days (#38).
- Security updates for an ignored (central) package are not opened by Dependabot while it is in `ignore:`; the central versions are raised by the sync PR instead, which the supply-chain report watches.
