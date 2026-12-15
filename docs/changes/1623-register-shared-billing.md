# #1623 Register the shared billing service

## Change

| File | Content |
|---|---|
| `registry/projects.json` | `sharedServices` slot 18: `shared-billing`, repo `shared-billing`, subdomain `billing`, db `billing`, ports web 8118, api 3118, db 15418 (ADR-0033 section 4) |
| `registry/repo-metadata.json` | Description and topics of the repo |
| `docs/projects.md` | Regenerated (`npm run docs`) |
| `sync.config.json` | Target `sirloinbh/shared-billing` with the `service` profile (no `autoMergeSync`: the agent reviews sync PRs until the service is deployed) |
| `scripts/test/*.test.mjs`, `fixtures/sync-snapshot.json` | Counts (16 proxy blocks, 20 sync targets, 4 services), the `billing` shared subdomain, the ghcr pull list, and the shared-billing snapshot |

## Choices made without asking

- Ports follow the slot formula (8100 / 3100 / 15400 + 18).
- Subdomain `billing`: the proxy forwards it like any service. Nothing is deployed yet; the DNS record and the proxy copy are user steps when the service goes live.

## User steps

1. GitHub App: add `shared-billing` to the installed repos so the `sync` workflow can open PRs there ([user-steps.md](../user-steps.md) 3-3), and give the repo package read access.
2. DNS (`billing` record) and SSM read access: shared-aws-infrastructure change, then `terraform apply`, only when the service is deployed.

## Verification

- `npm run check`: see the PR.
