# Harden the host proxy containers (sirloinbh/shared-security#32)

| File | Change |
|---|---|
| `scripts/lib/proxy.mjs` | nginx: read-only filesystem with tmpfs, no capabilities but the four it needs, no new privileges. certbot: no capabilities but `DAC_OVERRIDE`, no new privileges |
| `scripts/test/proxy-container.test.mjs` | Starts the pinned nginx image with the compose file's limits, then `nginx -t` and a reload |

User step: copy the new proxy `compose.yaml` to the server and run `docker compose up -d` in that folder (docs/server-proxy.md). Then run `cert.sh dry-run`.
