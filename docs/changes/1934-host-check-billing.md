# 1934. The daily host check skips billing until it is deployed

- `scripts/host-check-known.json` lists `billing.daysofme.com` as not deployed yet, like news-digest and job-hunt. Remove the entry with the first deploy; the report names it as soon as it passes.
- Eight listed gaps that now pass are removed (workout-memo, health-log, dev-career-portfolio, mock-trading and home), so the job fails again when one of them comes back.
- Still red: `wiki.daysofme.com` sends no security headers with its sign-in redirect. That is fixed in sirloinbh/develop-skill.
- The weekly ZAP scan skips the hosts of the same list, so it now scans `mock-trading` and `home` as well.
