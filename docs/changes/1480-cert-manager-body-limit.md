# #1480 cert-manager request body limit of 64 MB

## Purpose

cert-manager had no `service.apiBodyMb`, so both its own nginx and the shared host proxy cut `/api/` bodies at 1 MB. The 5 MB certificate file upload and any backup restore over 1 MB already answered 413 in production. cert-manager#283 adds the uploaded files to the JSON backup (up to 40 MB of files, about 54 MB of base64), and its API now reads import bodies up to 64 MB.

## Changes

- `registry/projects.json`: `service.apiBodyMb: 64` for cert-manager (the schema maximum is 100). One key.
- `docs/projects.md` is unchanged by it; the generated sync output changes in two places: the cert-manager `frontend/nginx.conf` (`client_max_body_size 64m`) and the generated `nginx/apps.conf` (`location /api/` of cert-manager).

## User step (production)

The sync PR in cert-manager changes the app's own nginx when it is merged and deployed. The shared host proxy is separate and needs the regenerated file:

1. In project-standards after this merge: `npm run proxy` (writes `.local/proxy/`).
2. Copy `.local/proxy/nginx/apps.conf` to `/opt/project-standards/proxy/nginx/apps.conf` on the server, as in [server-proxy.md](../server-proxy.md) "Changes later".
3. On the server: `cd /opt/project-standards/proxy && sudo bash cert.sh reload` (it runs `nginx -t` first and does not reload a broken config).
4. Check: upload a certificate file over 1 MB in cert-manager and export then import a backup.

## Verification

- `npm run docs` and `npm run check` pass.
