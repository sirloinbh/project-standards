# 1821. A larger body limit for the restore paths

## What changed

| File | Content |
|---|---|
| `registry/projects.json`, `projects.schema.json` | `service.largeBodies: [{ path, mb }]`, the paths that take a much larger body than the rest of `/api/` |
| `scripts/lib/large-bodies.mjs`, `proxy.mjs`, `vars.mjs`, `nginx.conf.tmpl` | The app's nginx and the host proxy get one `location = <path>` for each of them |
| `scripts/lib/body-limits.mjs`, `standards-check.mjs` | `standards:check` in each app compares the body limits written in `backend/src` with `frontend/nginx.conf` and fails when the API accepts more. A limit it cannot read from the code is a warning |

| App | Restore path | Restore (MB) | Other `/api/` (MB) |
|---|---|---|---|
| life-journal | `/api/restore` | 100 | 6 (unchanged) |
| money-ledger | `/api/backup/restore` | 100 | 9 (photos are 8) |
| dev-career-portfolio | `/api/data/import` | 100 | 6 (files are 5) |
| plan-routine | `/api/export/import` | 50 | 1 |
| mock-trading | `/api/backup/restore` | 30 | 1 |
| workout-memo | `/api/backup/preview`, `/api/backup/restore` | 11 | 3 (the cardio import is 2) |

## Decisions

- One larger path instead of a larger `service.apiBodyMb`: chosen by the coordinator of the work on 2026-12-29, not by the owner. The larger limit is for signed-in use, and nginx cannot check a sign-in. All six routes check it before they read the body.
- `proxy_request_buffering off` on those paths: nginx passes the body on as it arrives. Otherwise it first stores the whole body in the container's temp folder, which is in memory, before the API can answer 401.
- nginx allows 1 MB more than the API, so the API answers with its own JSON 413.
- money-ledger's API accepted 400 MB. Its real backup was about 22 MB with no photos on 2026-12-29 (measured by size only), so 100 MB is enough; the API limit goes down to 100 MB in money-ledger#565.
- cert-manager, health-log and study-log keep one limit for all of `/api/`.

## Limits

- The server has 2 GB of memory. The API still parses a restore in memory, so a file near 100 MB was not shown to work there.

## Server step (owner's approval)

The host proxy file on the server is a separate copy, so a restore over 1 MB still gets 413 in production until the new blocks are added there. The diff and the commands are in a comment on #1821; the other differences stay in #1763.

## Checks

- `node --test scripts/test/large-bodies.test.mjs`. On CI it runs both nginx layers in a chain: a restore without a sign-in gets 401 after 1 of 40 MB, a 40 MB body with one arrives whole, and other paths still answer 413 over their limit
- The new check was run on the main branch of 10 apps: only money-ledger's 400 MB is reported
