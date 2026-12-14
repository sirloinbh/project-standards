# #1614 admin.daysofme.com behind an IP allow list

- Issue: https://github.com/sirloinbh/project-standards/issues/1614
- Branch: `feat/1614-admin-allow-list`

## Changes

- `scripts/lib/proxy.mjs`: the shared-security host gets its own server block. Only `/admin` and `/api/health` (loopback only) are passed to the app; `/admin` needs `$admin_allowed`, a `geo` map that is `0` by default and reads `/etc/nginx/allow/admin-*.conf`. Everything else is a plain 404. `X-Forwarded-For` is replaced, not appended to. The compose file mounts `./nginx/allow`.
- `scripts/lib/admin-allow.mjs`: renders `admin-allow.sh` (`refresh`, `show`): reads SSM `/sirloinbh/shared-security/admin-allowed-ips`, validates every entry, writes the geo lines, reloads nginx when they changed. A bad entry or a failed SSM read keeps the old list; an empty list means nobody.
- `docs/server-proxy.md`: the section "Admin host allow list" and the new file in the table.
- `scripts/test/admin-allow.test.mjs`: the block's shape, closed by default, the generator never writes the live list, and the validation in real bash (including entries that try to inject nginx config).

## User step

- Create the SSM parameter `/sirloinbh/shared-security/admin-allowed-ips` with your addresses, check the server key pair may read it, copy the regenerated proxy files and run `admin-allow.sh refresh`; the `admin` DNS record is separate (shared-aws-infrastructure). Until then the host answers 404 to everyone.

## Not done

- `nginx -t` was not run here (no nginx locally); `admin-allow.sh refresh` runs it on the server before reloading, and a failure leaves nginx on its old config.
