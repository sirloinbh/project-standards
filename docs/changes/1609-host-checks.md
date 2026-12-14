# #1609 Scheduled checks of every host: security headers, TLS and cookie flags

- Issue: https://github.com/sirloinbh/project-standards/issues/1609
- Branch: `feat/1609-host-checks`

## Changes

- `scripts/lib/host-check.mjs`, `scripts/host-check.mjs`: one HTTPS GET per host from the registry (active apps and shared services). Checks: reachable, HSTS (max-age at least one year), CSP, nosniff, frame protection (`X-Frame-Options` or `frame-ancestors`), TLS 1.2 or 1.3, certificate with at least 14 days left, and Secure, HttpOnly and SameSite on every `Set-Cookie`.
- `scripts/host-check-known.json`: known gaps per host with a reason. The job fails only on a failure that is not listed (a regression) and reports a listed gap that now passes so the list shrinks. Today it lists the missing CSP and frame protection of the eight app web pages (#1633) and the four hosts that are not deployed yet.
- `.github/workflows/security-report.yml`: the host check runs first (no token needed), then the alert report; both go to the job summary and the artifact, and the job fails on a regression.
- `scripts/test/host-check.test.mjs`: removing a header fails that check, weak HSTS, TLS, certificate and cookies fail, the known list works.

## Not done

- The admin host (#1614) joins the list automatically once it is in the registry.
- Sending the result to the shared-security event store waits for #1604.
