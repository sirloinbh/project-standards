# #1676 Remove fixed CSP and frame entries from the host-check known gaps

- Issue: https://github.com/sirloinbh/project-standards/issues/1676
- Branch: `chore/1676-host-check-known-csp`

`docs/changes/1633-app-csp.md` said to remove each host's `csp` and `frame` entries once its sync PR had deployed. Live check on 2026-12-16: study-log, life-journal, money-ledger, cert-manager and plan-routine send `Content-Security-Policy` and `X-Frame-Options: DENY`.

- `scripts/host-check-known.json`: the five hosts are removed. workout-memo, health-log and dev-career-portfolio keep their entries (no CSP header yet); mock-trading and news-digest keep their reachability entries.

Verification: `npm run check`.
