# #1432 Managed CONTRIBUTING.md links only to files every app has

Part of #1303. The managed `CONTRIBUTING.md` linked `docs/deployment.md` and `docs/backup-restore.md`, which most apps do not have (the scaffold copies them once, so older apps never got them).

## Change

| File | Content |
|---|---|
| `templates/app/CONTRIBUTING.md.tmpl` | "Deployment and operations" and "Backup and restore" link to the central runbooks (`docs/runbooks/deploy.md`, `docs/runbooks/backup-restore.md`) by full URL |
| `scripts/test/scaffold.test.mjs` | Every relative link in the rendered `CONTRIBUTING.md` must point to a scaffolded file; the two old links must not come back |

## Notes

- The other relative links (`README.md`, `AGENTS.md`, `AGENTS.project.md`, `docs/daily/README.md`, `docs/next-steps/README.md`, `database/README.md`) exist in all nine apps (checked on 2026-12-04).
- The sync PRs update `CONTRIBUTING.md` in each app after this merges.
