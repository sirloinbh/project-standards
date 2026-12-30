# Container hardening

Threat H1 ([threat-model.md](../security/threat-model.md)): a compromised container must not reach another app's data or secrets on the one host. Every container in every app and shared-service `compose.yaml` has these settings (shared-security#32, parent #21). The pattern is in `scaffold/app/compose.yaml`.

| Container | Settings |
|---|---|
| `api` (node) | `read_only: true`, `tmpfs: [/tmp]`, `cap_drop: [ALL]`, `security_opt: ['no-new-privileges:true']`. The image already runs as `USER node`. |
| `web` (nginx) | `read_only: true`, `tmpfs: [/var/cache/nginx, /run, /tmp]`, `cap_drop: [ALL]`, `cap_add: [CHOWN, SETUID, SETGID, NET_BIND_SERVICE]`, `no-new-privileges`. nginx starts as root to bind port 80 and runs its workers as `nginx`. |
| `db` (postgres) | `no-new-privileges`, `cap_drop: [ALL]`, `cap_add: [CHOWN, DAC_OVERRIDE, FOWNER, SETUID, SETGID]`. The root filesystem stays writable in this round; a read-only Postgres (tmpfs for `/var/run/postgresql`, `/tmp`) is a later step. |

- Anything an app writes at run time (uploads, caches, generated files) goes to a named volume or `tmpfs`, never to the image filesystem. Add that path to the service when you add the feature.
- One network per app already holds: each app is its own compose project with its own `db`, and only `shared-auth` and `shared-ai` are shared (external networks, private addresses). Each app's database is its own container, so its role owns only its own database.
- The compliance report's "Container hardening" column (Security baseline table) lists the gaps per repo: `no-new-privileges`, `cap_drop ALL`, `read_only` (not required for Postgres). It only reports for now.
- Rollout: an app is changed in its own PR; its merge deploys, so check `docker inspect` (`ReadonlyRootfs`, `CapDrop`, `SecurityOpt`), health 200, logs without "read-only file system" errors for 10 minutes, and one backup run before the next app.

## Memory limits (#1830)

All apps share one server with 2 GB of memory and 2 GB of swap. Without a limit, a leak in one container can make the kernel stop a process of another app or of shared-auth. Every `api`, `db` and `web` in `compose.yaml` therefore has `mem_limit` and `memswap_limit`; `standards-check` warns when one is missing.

| Container | `mem_limit` | `memswap_limit` | Highest use measured (2026-12-30) |
|---|---:|---:|---:|
| `api` | 512m | 1g | 104 MiB |
| `api` that restores a backup of 50 MB or more in one request | 1g | 2g | not measured on the server |
| `db` | 256m | 512m | 104 MiB |
| `web` | 64m | 128m | 6 MiB |

- **A limit is not a reservation.** The limits add up to more than the server has. They stop one container from taking everything; they do not make memory.
- **`memswap_limit` is memory plus swap.** Keep it at twice `mem_limit`. With the same value the container cannot swap, and the about 500 MiB of idle pages that are in swap now would come back into memory.
- **Node reads the limit.** Its heap gets about 260 MiB at 256m to 512m, 430 MiB at 768m and 560 MiB at 1g; without a limit it takes up to 2 GB.
- **Why 1g for a large restore:** reading a JSON body of 100 MB and parsing it takes about 525 MiB (Node 24.11, before validation and SQL), and at 256m the process is killed. A body of 50 MB takes about 280 MiB. These are the apps with a `service.largeBodies` path of 50 MB or more in the registry: life-journal, money-ledger, dev-career-portfolio and plan-routine. cert-manager is the exception: its restore takes up to 62 MB, but `api` stays at 512m, because parsing and validating 61.7 MB peaked at 488 MB (#1940).
- A container over its limit is stopped by the kernel and started again by `restart: unless-stopped`. `docker inspect --format '{{.State.OOMKilled}}' <container>` shows it.
