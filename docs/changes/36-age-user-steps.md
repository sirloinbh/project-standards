# Age encryption steps in the user steps (sirloinbh/shared-security#36)

Docs only. `docs/user-steps.md` (the S3 key step) now lists the one-time age setup for the backup encryption of `docs/changes/36-age-encrypt-dumps.md`: install `age` on the server, generate the key pair on the PC, keep the private key in two places, set `BACKUP_AGE_RECIPIENT` in `/opt/project-standards/.env`, check one dump.
