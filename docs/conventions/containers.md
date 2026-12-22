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
