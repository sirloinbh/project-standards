# #1523 health-log request body limit of 8 MB

## Purpose

health-log#429 added a full JSON backup and restore. The restore route accepts an 8 MB body, but health-log had no `service.apiBodyMb`, so its own nginx and the shared host proxy cut `/api/` bodies at 1 MB. A backup file over 1 MB would answer 413 on restore. Today's data is far below 1 MB, so nothing fails yet. Same fix as #1480.

## Changes

- `registry/projects.json`: `service.apiBodyMb: 8` for health-log. One key.
- `docs/projects.md` and the sync snapshot are unchanged. The generated output changes in the health-log `frontend/nginx.conf` (`client_max_body_size 8m`) and the generated `nginx/apps.conf` (`location /api/` of health-log).

## User step (production)

The sync PR in health-log changes the app's own nginx. The shared host proxy needs the regenerated file:

1. In project-standards after this merge: `npm run proxy` (writes `.local/proxy/`).
2. Copy `.local/proxy/nginx/apps.conf` to `/opt/project-standards/proxy/nginx/apps.conf` on the server, as in [server-proxy.md](../server-proxy.md) "Changes later".
3. On the server: `cd /opt/project-standards/proxy && sudo bash cert.sh reload` (runs `nginx -t` first).
4. Check: restore a health-log backup over 1 MB.

## Verification

- `npm run docs`, `UPDATE_SNAPSHOT=1 npm test` and `npm run check` pass.
