# Keep the security alert list out of the public report run (sirloinbh/shared-security#85)

## What changed

| File | Content |
|---|---|
| `scripts/security-report.mjs` | Prints only a pass or fail line. No `--out` file and no report in the job summary |
| `scripts/lib/security-report.mjs` | `publishPrivately` keeps one open issue "Daily security report" in the private shared-security repo, and adds a comment while critical alerts are overdue |
| `.github/workflows/security-report.yml` | Passes the sync App settings for that issue. The artifact holds `host-check.md` only |
| `scripts/test/security-report.test.mjs` | The output holds no alert title, repo name or link, also when the private write fails |

## Past runs (checked 2026-12-28)

`SECURITY_ALERTS_TOKEN` is not set, and the logs of past runs say the alert part was skipped. No run or artifact holds alert rows, so nothing was deleted.

## Decisions

- The private place is an issue in shared-security, written with the sync App (Issues read and write). No new token.
- The job still fails for a critical alert older than 7 days, and also when the private report cannot be written.

## Checks

- `node --test scripts/test/security-report.test.mjs`
- `npm run check`
- Not run: a real report, which needs the alerts token.
