# #1611 Daily security report across repos

- Issue: https://github.com/sirloinbh/project-standards/issues/1611
- Branch: `feat/1611-security-report`

## Changes

- `scripts/lib/security-report.mjs`: reads the open Dependabot, code scanning and secret scanning alerts of a repo (up to 500 per kind), sorts them most severe and oldest first, and renders the markdown report. A kind the token cannot read shows as `?`, never as zero. A secret scanning alert counts as critical.
- `scripts/security-report.mjs`: runs it over the sync targets and this repo, prints the report, appends it to the job summary, and exits 1 when a critical alert is older than 7 days. Without `SECURITY_ALERTS_TOKEN` it skips.
- `.github/workflows/security-report.yml`: daily at 00:30 KST, report as summary and artifact; the failing job is the alert.
- `scripts/test/security-report.test.mjs`: severity mapping, ordering, the 7-day rule, three repos in one report, unreadable kinds.

## User step

- Create a fine-grained read-only token (repository permissions: Dependabot alerts, Code scanning alerts, Secret scanning alerts, Metadata; all `sirloinbh` repos) and store it as the secret `SECURITY_ALERTS_TOKEN` in `sirloinbh/project-standards`. Until then the job skips. The ADR-0033 plan also keeps it in SSM for shared-security (#1603), which is a later step.

## Not done

- The report is not yet fed to the shared-security event store (#1604); it lands in the job summary only.

## Changed later

The report no longer goes to the job summary or an artifact: see `85-private-security-report.md`.
