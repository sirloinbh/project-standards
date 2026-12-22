# Encrypt database dumps with age before the S3 upload (sirloinbh/shared-security#36)

Threat C4: the S3 copy of a dump (health, money and journal data) relied on bucket encryption only, which anyone with read access bypasses.

## What changed

- `templates/deploy/deploy/backup.sh.tmpl`: when `BACKUP_AGE_RECIPIENT` (the owner's age **public** key, from the shared server file or the app `.env`) is set, the dump and its `.counts` file are encrypted with `age` and uploaded as `<file>.sql.gz.age` and `<file>.counts.age`. The temporary encrypted file is removed on every exit.
  - Not set: the copy goes unencrypted and the script prints a warning each time, so backups keep working until the key exists.
  - Set but unusable (not an `age1...` key, or `age` not installed): the S3 copy fails with exit 3 (the local dump is kept, a deploy goes on). It never falls back to a plain upload.
  - The local dump stays a plain `.sql.gz`: the weekly restore check reads it, and it is on the server anyway.
- `docs/runbooks/backup-restore.md`: new section "Encrypt the S3 copy with age" (install, generate the key pair on the PC, two copies of the private key, set the public key, check, lost key); the quarterly drill downloads `.age` files and decrypts them first.
- `scripts/restore-drill.mjs`: the issue checklist and steps name `.age` files and the decrypt step; it tells the user never to paste the private key.
- Tests: `scripts/test/deploy-backup.test.mjs` (plain copy with warning, encrypted copy and names, unusable recipient) with a fake `age` in `deploy-backup-helpers.mjs`; `scripts/test/restore-drill.test.mjs`.

## Applies to

Every app and shared service with a database (shared-auth, shared-ai, shared-security included) uses the same `backup.sh`, so the change reaches them all by sync.

## User steps

1. `sudo apt-get install -y age` on the server.
2. Generate the key pair on the PC (`age-keygen`), store the private key in the password manager **and** offline.
3. Put `BACKUP_AGE_RECIPIENT=age1...` in `/opt/project-standards/.env`.
4. Run one dump and, at the next quarterly drill, restore an encrypted copy. Then new objects in the bucket are `.age` files.

`docs/user-steps.md` (the S3 key section) should list `BACKUP_AGE_RECIPIENT`; it is outside this change's owned paths and is left to the coordinator.
