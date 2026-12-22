# #32 Container hardening, part 1: the pattern and the report (card: sirloinbh/shared-security#32)

## Changes

- `scaffold/app/compose.yaml`: api and web read-only with tmpfs, `cap_drop: [ALL]` (web and db add only what they need), `no-new-privileges` on all three. Postgres stays writable this round (coordinator limit).
- `docs/conventions/containers.md`: the settings, where an app writes, how to roll out.
- `docs/security/threat-model.md`: H1 points at it.
- `scripts/lib/security-baseline.mjs`, `scripts/lib/compliance.mjs`: report-only column "Container hardening" in the Security baseline table (reads `compose.yaml`; app profile).
- Tests in `scripts/test/security-baseline.test.mjs`.

## Not in this PR

Per-repo compose changes: pilot study-log, then plan-routine, life-journal, cert-manager, money-ledger, mock-trading, job-hunt, shared-ai. workout-memo, health-log, dev-career-portfolio, news-digest and shared-auth wait for the coordinator. `scripts/lib/proxy.mjs` (the proxy compose) is not touched.
