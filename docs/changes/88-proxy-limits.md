# Per-address limits on the host proxy (sirloinbh/shared-security#88)

`scripts/lib/proxy.mjs` now writes connection and request limits and shorter client timeouts into `nginx/apps.conf`, with a lower request rate for the sign-in host. The values are in `docs/server-proxy.md`.

## User step

Regenerate and copy the proxy files to the server, then reload (tracked in #1763). Nothing changes on the server until then.

## Checks

- `node --test scripts/test/proxy.test.mjs`
- `npm run check`
