# #1295 Raise the life-journal API body limit to 6 MB for photos

- Issue: [#1295](https://github.com/sirloinbh/project-standards/issues/1295)
- Branch: `chore/1295-life-journal-body-limit`
- Follows #589 and #1117 (`service.apiBodyMb`); related: life-journal #29 (item photos)

## Changes — 2026-11-30

- `registry/projects.json`: slot 4 `service.apiBodyMb` is 6. The managed app `nginx.conf` and the generated host proxy block for life-journal then have `client_max_body_size 6m;`.
- Why 6: life-journal accepts a photo as the raw request body (`express.raw`, `MAX_PHOTO_BYTES` = 5 MiB in `backend/src/item-photos.ts`), with no multipart overhead. 6 MB is above that, so the API answers its own 400/413 and nginx does not cut the upload first.
- Known and unchanged: the life-journal restore endpoint accepts up to 100 MB (`RESTORE_BODY_LIMIT_MB`), so a restore file over 6 MB is still refused by nginx, as a file over 1 MB was before. Raise the value again if restores of that size are needed.
- Nothing changes on the server until the synced `nginx.conf` is deployed and the regenerated `nginx/apps.conf` is copied and nginx reloaded (user step; this PR does not deploy).

## Verification

See the PR.
