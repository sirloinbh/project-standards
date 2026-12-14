# #1603 Register the shared security service

## Change

| File | Content |
|---|---|
| `registry/projects.json` | `sharedServices` slot 17: `shared-security`, repo `shared-security`, subdomain `admin`, db `security`, ports web 8117, api 3117, db 15417 (ADR-0033 section 3) |
| `docs/projects.md` | Regenerated (`npm run docs`) |
| `sync.config.json` | Target `sirloinbh/shared-security` with the `service` profile (no `autoMergeSync`: sync PRs are reviewed by the agent until the service is deployed) |
| `scripts/test/*.test.mjs`, `fixtures/sync-snapshot.json` | Counts (15 proxy blocks, 19 sync targets), the `admin` shared subdomain, the ghcr pull list, and the shared-security snapshot |

## Choices made without asking

- Ports follow the slot formula (8100 / 3100 / 15400 + 17), like the other services.
- The `admin` subdomain is the admin console address from ADR-0033 section 5. The proxy forwards it to the web port like any service; the IP allow list (#1614) is a later change in shared-aws-infrastructure.

## User steps

1. GitHub App: add `shared-security` to the installed repos so the `sync` workflow can open PRs there ([user-steps.md](../user-steps.md) 3-3), and give the repo package read access.
2. DNS (`admin` record) and SSM read access: shared-aws-infrastructure change, then `terraform apply`.
3. Proxy: regenerate and copy `nginx/apps.conf` as in [server-proxy.md](../server-proxy.md) "Changes later". Do not do this before the IP allow list (#1614) exists, or admin is open to everyone.

## Verification

- `npm run check`: see the PR.
