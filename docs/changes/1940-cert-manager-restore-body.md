# 1940. cert-manager's restore is not stored in its web container

- `registry/projects.json`: `/api/data-transfer/import` is a `largeBodies` path of 64 MB (the API's own limit), and the rest of `/api/` goes from 64 to 6 MB (a certificate file is 5 MB).
- nginx passes the restore on as it arrives. Before, it stored all of it in a tmpfs, which counts as memory of the 64 MB `web` container.
- The sign-in is checked first: in `backend/src/app.ts` the guard on `/api` is registered before the import route, which reads its own body.

**Server step (owner, #1763):** the host proxy file on the server is a separate copy. Until the new block is there, the host proxy still stores the body, as today; restores keep working.
