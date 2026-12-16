# #1679 A root run of backup.sh leaves no failing signal

## Problem
`sudo bash deploy/backup.sh dump` failed on the `ubuntu`-owned lock file, and the exit handler still wrote a root-owned `fail` backup signal that the `ubuntu` timer could not replace. The AWS sink then counted a failing backup although the next dump worked.

## Change
- `templates/deploy/deploy/backup.sh.tmpl`: refuses to run as root (exit 2) before the exit handler is armed, so no signal is written.
- `scripts/lib/signals.sh`: `record` by root keeps the owner of an existing record; `record` by another user prints the file and the one-time fix instead of a bare `mv` error.
- Docs: `docs/server-proxy.md`, the backup runbook template: run manual dumps as `ubuntu`.
- Tests: a root run leaves no signal, dump or docker call; a foreign record is not replaced by a non-owner and keeps its owner under root.

## Not changed
The lock file stays in `/run/lock`: with the root refusal there is no second user to open it.

## Rollout
Sync PRs deliver `backup.sh`; the user copies the regenerated `signals.sh` to `/opt/project-standards/proxy/` (docs/runbooks/proxy.md).
