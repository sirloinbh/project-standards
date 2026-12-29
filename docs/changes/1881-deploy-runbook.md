# 1881. Deploy runbook with commands that run

## What changed

- `docs/runbooks/deploy.md` gave commands that an app repo cannot run. Deploy and rollback now use `deploy/remote-deploy.sh` on the server, and the runbook says that a rollback pauses the auto deploy until the next commit on main.
- Server setup, plan and apply, allowed IPs and teardown link to the operations document of `shared-aws-infrastructure`, where the one server is.
- `deploy/bootstrap-env.sh` creates the server `.env`, not user-data.
- Port 443 is open to everyone; only SSH and port 80 are limited.
- The first comment of `deploy/remote-deploy.sh` no longer names `scripts/deploy.ps1`.

The text follows sirloinbh/home#62.

## App repos with their own copy

- mock-trading: `docs/deployment.md` has the old text (its `scripts/deploy.ps1` does not exist). Follow-up: sirloinbh/mock-trading#188.
- workout-memo: its own document names `scripts/deploy.ps1`, which exists there, so it is correct.
- home: already corrected. The other apps have no copy.
